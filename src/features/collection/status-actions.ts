"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseCollections } from "@/shared/cache/tags";
import { istanbulToday } from "@/shared/sprints/types";
import { remove_cover_file } from "./cover-upload";
import { COLLECTION_PATH, COLLECTIONS_PATH } from "./paths";
import { count_rule_matches, get_collection } from "./queries";
import { collection_phase, validate_schedule } from "./schedule";
import { is_timestamp, is_uuid } from "./schemas";
import {
  COLLECTION_FEATURED_CHANGED,
  COLLECTION_INVALID_FORM,
  COLLECTION_NO_ACCESS,
  COLLECTION_NO_PRODUCTS,
  COLLECTION_NO_RULE_MATCH,
  COLLECTION_NOT_LIVE,
  COLLECTION_STALE_ERROR,
  COLLECTION_STATUS_FAILED,
  type CollectionSchedule,
  type CollectionStatus,
  type CollectionStatusResult,
} from "./types";

/**
 * Koleksiyonun yayın işlemleri (T-128 · US-8.1.4). Hepsi yetki → biçim → koşullu yazma sırasıyla
 * çalışır: kayıt ekranın bildiği sürümde (`updated_at`) ve izin verilen durumda değilse yazılmaz.
 * İzinli geçişler: Taslak → Yayında ⇄ Kapalı; veritabanı da aynı kuralı ve en az bir ürünü denetler.
 * İşlem geçmişini (kim, ne zaman) veritabanı tetikleyicisi aynı işlemde yazar (AC-8.1.4-04).
 */

const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";

type Failure = Extract<CollectionStatusResult, { ok: false }>;
const STALE: Failure = { ok: false, stale: true, error: COLLECTION_STALE_ERROR };

async function marketplace() {
  return (await createClient()).schema("marketplace");
}

/** Action'lar istemciden her değerle çağrılabilir; yetki ve biçim burada durur. */
async function refuse(id: unknown, version: unknown): Promise<Failure | null> {
  if (!(await isProgramTeam())) return { ok: false, error: PROGRAM_TEAM_REQUIRED };
  if (!is_uuid(id) || typeof version !== "string" || !is_timestamp(version)) {
    return { ok: false, error: COLLECTION_INVALID_FORM };
  }
  return null;
}

function failure(scope: string, error: { code?: string; message?: string }): Failure {
  if (error.code === "42501") return { ok: false, error: COLLECTION_NO_ACCESS };
  console.error(`[collection] ${scope}:`, error.code, error.message);
  return { ok: false, error: COLLECTION_STATUS_FAILED };
}

function read_schedule(schedule: unknown) {
  const { starts_on, ends_on } = (schedule ?? {}) as Partial<CollectionSchedule>;
  if (typeof starts_on !== "string" || typeof ends_on !== "string") return null;
  return validate_schedule({ starts_on, ends_on }, istanbulToday());
}

type Patch = {
  status?: CollectionStatus;
  starts_on?: string | null;
  ends_on?: string | null;
  is_featured?: boolean;
};

/** Koşullu yazma: satır dönmezse kayıt değişmiş, silinmiş ya da başka durumdadır. */
async function write(
  id: string,
  version: string,
  from: CollectionStatus[],
  patch: Patch,
  /** Beklenen veritabanı hataları için kullanıcı metni. */
  messages: Record<string, string> = {},
): Promise<CollectionStatusResult> {
  const { data, error } = await (
    await marketplace()
  )
    .from("collections")
    .update(patch)
    .eq("id", id)
    .eq("updated_at", version)
    .in("status", from)
    .select("updated_at")
    .maybeSingle();
  if (error) {
    const message = error.code ? messages[error.code] : undefined;
    return message ? { ok: false, error: message } : failure("collections.status", error);
  }
  if (!data) return STALE;
  revalidatePath(COLLECTIONS_PATH);
  revalidatePath(COLLECTION_PATH(id));
  expireShowcaseCollections({ id });
  return { ok: true, updated_at: data.updated_at };
}

/**
 * Taslağı yayımlar ya da kapalı koleksiyonu yeniden yayımlar (AC-8.1.4-01, -03). Veritabanı herhangi
 * bir ürünü yeterli sayar; Akıllı'da kurala uyan en az bir ürün koşulu burada denetlenir (AC-8.1.2-02).
 */
export async function publish_collection(
  id: string,
  version: string,
  schedule: CollectionSchedule,
): Promise<CollectionStatusResult> {
  const refused = await refuse(id, version);
  if (refused) return refused;
  const dates = read_schedule(schedule);
  if (!dates) return { ok: false, error: COLLECTION_INVALID_FORM };
  if (!dates.ok) return dates;
  const target = await get_collection(id);
  if (!target.ok) return { ok: false, error: target.error };
  if (!target.data) return STALE;
  if (target.data.kind === "smart") {
    const matches = await count_rule_matches(id);
    if (!matches.ok) return { ok: false, error: matches.error };
    if (matches.data === 0) return { ok: false, error: COLLECTION_NO_RULE_MATCH };
  }
  return write(
    id,
    version,
    ["draft", "closed"],
    { status: "published", ...dates.data },
    { [CHECK_VIOLATION]: COLLECTION_NO_PRODUCTS },
  );
}

/** Yayındaki koleksiyonun tarihleri. İleri tarihe alınan koleksiyon görünmez; öne çıkan da kalmaz. */
export async function update_collection_schedule(
  id: string,
  version: string,
  schedule: CollectionSchedule,
): Promise<CollectionStatusResult> {
  const refused = await refuse(id, version);
  if (refused) return refused;
  const dates = read_schedule(schedule);
  if (!dates) return { ok: false, error: COLLECTION_INVALID_FORM };
  if (!dates.ok) return dates;
  const phase = collection_phase({ status: "published", ...dates.data }, istanbulToday());
  return write(id, version, ["published"], {
    ...dates.data,
    ...(phase === "live" ? {} : { is_featured: false }),
  });
}

/** Kapatır; öne çıkan işaretini veritabanı kaldırır (AC-8.1.4-03). */
export async function close_collection(
  id: string,
  version: string,
): Promise<CollectionStatusResult> {
  return (await refuse(id, version)) ?? write(id, version, ["published"], { status: "closed" });
}

export async function unfeature_collection(
  id: string,
  version: string,
): Promise<CollectionStatusResult> {
  return (await refuse(id, version)) ?? write(id, version, ["published"], { is_featured: false });
}

/**
 * Tek öne çıkan koleksiyon (AC-8.1.4-02). Tekil indeks yüzünden önce öncekinin işareti kalkar, sonra
 * yenisi işaretlenir; iki ayrı istektir. Bu yüzden hedef önce kontrol edilir, ikinci istek başarısız
 * olursa öncekinin işareti geri konur. Veritabanında tek işlem yapan fonksiyon eklenince ona geçilir.
 */
export async function feature_collection(
  id: string,
  version: string,
): Promise<CollectionStatusResult> {
  const refused = await refuse(id, version);
  if (refused) return refused;
  const target = await get_collection(id);
  if (!target.ok) return { ok: false, error: target.error };
  if (!target.data || target.data.updated_at !== version) return STALE;
  if (target.data.is_featured) return { ok: true, updated_at: version };
  if (collection_phase(target.data, istanbulToday()) !== "live") {
    return { ok: false, error: COLLECTION_NOT_LIVE };
  }

  const db = await marketplace();
  const previous = await db
    .from("collections")
    .update({ is_featured: false })
    .eq("is_featured", true)
    .select("id")
    .maybeSingle();
  if (previous.error) return failure("collections.unfeature", previous.error);

  const result = await write(
    id,
    version,
    ["published"],
    { is_featured: true },
    { [UNIQUE_VIOLATION]: COLLECTION_FEATURED_CHANGED },
  );
  if (previous.data) {
    if (!result.ok) {
      const { error } = await db
        .from("collections")
        .update({ is_featured: true })
        .eq("id", previous.data.id)
        .eq("status", "published");
      // Başkası araya başka koleksiyon işaretlediyse onun seçimi geçerlidir.
      if (error && error.code !== UNIQUE_VIOLATION) failure("collections.refeature", error);
    }
    revalidatePath(COLLECTION_PATH(previous.data.id));
    expireShowcaseCollections({ id: previous.data.id });
  }
  return result;
}

/** Yalnız hiç yayımlanmamış taslağı kalıcı olarak siler ve listeye döner (AC-8.1.4-03). */
export async function delete_collection(
  id: string,
  version: string,
): Promise<CollectionStatusResult> {
  const refused = await refuse(id, version);
  if (refused) return refused;
  const { data, error } = await (
    await marketplace()
  )
    .from("collections")
    .delete()
    .eq("id", id)
    .eq("updated_at", version)
    .eq("status", "draft")
    .is("first_published_at", null)
    .select("id, cover_path")
    .maybeSingle();
  if (error) return failure("collections.delete", error);
  if (!data) return STALE;
  // Kapak dosyası koleksiyon silindikten sonra silinebilir (Storage kuralı).
  if (data.cover_path) await remove_cover_file(await createClient(), data.cover_path);
  revalidatePath(COLLECTIONS_PATH);
  expireShowcaseCollections({ id });
  redirect(COLLECTIONS_PATH);
}
