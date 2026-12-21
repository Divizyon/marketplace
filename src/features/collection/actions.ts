"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseCollections } from "@/shared/cache/tags";
import { fail, type Result } from "@/shared/result";
import { normalizeText } from "@/shared/text";
import { next_position, plan_move } from "./ordering";
import { WITH_COVER_FIELD } from "./cover-rules";
import { COLLECTION_PATH, COLLECTIONS_PATH, SAME_TITLE_PARAM } from "./paths";
import {
  get_collection,
  list_candidates,
  list_collection_items,
  list_collection_titles,
  list_positions,
  source_exists,
} from "./queries";
import {
  clamp_to_limit,
  is_timestamp,
  is_uuid,
  read_collection_form,
  validate_collection,
  validate_curator_note,
} from "./schemas";
import { collection_slug } from "./slug";
import {
  COLLECTION_EMBED_FAILED,
  COLLECTION_INVALID_FORM,
  COLLECTION_NO_ACCESS,
  COLLECTION_NOT_THEME,
  COLLECTION_PRODUCT_FAILED,
  COLLECTION_PRODUCT_NOT_PUBLISHED,
  COLLECTION_PRODUCTS_CHANGED,
  COLLECTION_SAVE_FAILED,
  COLLECTION_SEARCH_MAX,
  COLLECTION_STALE_ERROR,
  CURATOR_NOTE_CHANGED,
  CURATOR_NOTE_FAILED,
  CURATOR_NOTE_NOT_MEMBER,
  type CollectionDetail,
  type CollectionEmbedResult,
  type CollectionFormState,
  type CollectionInput,
  type CollectionProduct,
  type CollectionProductResult,
} from "./types";
import { has_same_title } from "./warnings";

const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";

type DbError = { code?: string; message?: string };

async function marketplace() {
  return (await createClient()).schema("marketplace");
}

function error_message(scope: string, error: DbError, fallback: string): string {
  if (error.code === "42501") return COLLECTION_NO_ACCESS;
  console.error(`[collection] ${scope}:`, error.code, error.message);
  return fallback;
}

/**
 * Yeni koleksiyon (AC-8.1.1-01). Sıra: oturum ve Program Ekibi yetkisi (lib/auth) → alan doğrulaması
 * → seçilen sprint/dönemin varlığı → kayıt. Durum veritabanında Taslak başlar. Aynı başlık kaydı
 * engellemez, düzenleme ekranında uyarı çıkar (AC-8.1.1-04). Hata dönüşünde değerler geri gider.
 *
 * Aynı formun ikinci gönderimi aynı adresi (`slug`) üretir; yeni kayıt açılmaz, ilkine gidilir.
 * Kapak seçildiyse yönlendirilmez: istemci kapağı koleksiyonun sürümüyle yükler, sonra gider.
 */
export async function create_collection(
  _prev: CollectionFormState,
  form_data: FormData,
): Promise<CollectionFormState> {
  const { key, values } = read_collection_form(form_data);
  if (!(await isProgramTeam())) return { values, error: PROGRAM_TEAM_REQUIRED };
  if (!is_uuid(key)) return { values, error: COLLECTION_INVALID_FORM };

  const validation = validate_collection(values);
  if (!validation.ok) return { values, fieldErrors: validation.fieldErrors };
  const refused = await check_source(validation.data);
  if (refused) return { values, ...refused };

  const slug = collection_slug(validation.data.title, key);
  const db = await marketplace();
  const inserted = await db
    .from("collections")
    .insert({ ...validation.data, slug })
    .select("id, updated_at")
    .single();

  let row = inserted.data;
  if (inserted.error) {
    if (inserted.error.code !== UNIQUE_VIOLATION) {
      return {
        values,
        error: error_message("collections.insert", inserted.error, COLLECTION_SAVE_FAILED),
      };
    }
    const existing = await db
      .from("collections")
      .select("id, updated_at")
      .eq("slug", slug)
      .maybeSingle();
    row = existing.data;
  }
  if (!row) return { values, error: COLLECTION_SAVE_FAILED };

  const same_title = await same_title_exists(validation.data.title, row.id);
  revalidatePath(COLLECTIONS_PATH);
  expireShowcaseCollections({ id: row.id });
  const href = `${COLLECTION_PATH(row.id)}${same_title ? `?${SAME_TITLE_PARAM}=1` : ""}`;
  // Kapak seçildiyse istemci önce kapağı yükler, sonra düzenleme ekranına gider.
  if (form_data.get(WITH_COVER_FIELD) === "1") {
    return { created: { id: row.id, updated_at: row.updated_at, href } };
  }
  redirect(href);
}

/**
 * Koleksiyon bilgilerini günceller. Tür oluşturduktan sonra değişmez: formdan gelen değil, kayıttaki
 * tür kullanılır. Kayıt ekranın bildiği sürüme koşulludur; araya başka kayıt girdiyse üstüne yazılmaz.
 */
export async function update_collection(
  _prev: CollectionFormState,
  form_data: FormData,
): Promise<CollectionFormState> {
  const { key, updated_at, values: sent } = read_collection_form(form_data);
  if (!(await isProgramTeam())) return { values: sent, error: PROGRAM_TEAM_REQUIRED };
  if (!is_uuid(key) || !is_timestamp(updated_at)) {
    return { values: sent, error: COLLECTION_INVALID_FORM };
  }

  const current = await get_collection(key);
  if (!current.ok) return { values: sent, error: current.error };
  if (!current.data) return { values: sent, stale: true, error: COLLECTION_STALE_ERROR };

  const values = { ...sent, kind: current.data.kind };
  const validation = validate_collection(values);
  if (!validation.ok) return { values, fieldErrors: validation.fieldErrors };
  const { title, description, story_markdown, color_theme, area, sprint_id, period_id } =
    validation.data;
  // Değişmeyen kaynak yeniden aranmaz: sonradan silinen dönem, başlığın düzeltilmesini engellemesin.
  if (sprint_id !== current.data.sprint_id || period_id !== current.data.period_id) {
    const refused = await check_source(validation.data);
    if (refused) return { values, ...refused };
  }

  const { data, error } = await (
    await marketplace()
  )
    .from("collections")
    .update({ title, description, story_markdown, color_theme, area, sprint_id, period_id })
    .eq("id", key)
    .eq("updated_at", updated_at)
    .select("updated_at")
    .maybeSingle();
  if (error) {
    return { values, error: error_message("collections.update", error, COLLECTION_SAVE_FAILED) };
  }
  if (!data) return { values, stale: true, error: COLLECTION_STALE_ERROR };

  revalidatePath(COLLECTIONS_PATH);
  revalidatePath(COLLECTION_PATH(key));
  expireShowcaseCollections({ id: key });
  return { success: true, values, updated_at: data.updated_at };
}

async function check_source(
  input: CollectionInput,
): Promise<Pick<CollectionFormState, "error" | "fieldErrors"> | null> {
  if (input.sprint_id !== null) {
    const found = await source_exists({ sprint_id: input.sprint_id });
    if (!found.ok) return { error: found.error };
    return found.data ? null : { fieldErrors: { sprint_id: "Listeden bir sprint seç." } };
  }
  if (input.period_id !== null) {
    const found = await source_exists({ period_id: input.period_id });
    if (!found.ok) return { error: found.error };
    return found.data ? null : { fieldErrors: { period_id: "Listeden bir dönem seç." } };
  }
  return null;
}

/** Uyarı kaydı engellemediği için okuma hatası "yok" sayılır; hata sorguda loglanır. */
async function same_title_exists(title: string, except_id: string | null): Promise<boolean> {
  const titles = await list_collection_titles();
  if (!titles.ok) return false;
  const others = titles.data.filter((row) => row.id !== except_id).map((row) => row.title);
  return has_same_title(title, others);
}

/** Yazarken aynı başlık kontrolü (AC-8.1.1-04); düzenlemede koleksiyonun kendisi sayılmaz. */
export async function check_same_title(title: string, except_id: string | null): Promise<boolean> {
  if (!(await isProgramTeam()) || typeof title !== "string") return false;
  return same_title_exists(title, except_id);
}

/** Tema koleksiyonuna eklenecek yayındaki ürünleri arar (AC-8.1.1-02). */
export async function search_candidates(q: string): Promise<Result<CollectionProduct[]>> {
  if (!(await isProgramTeam())) return fail(PROGRAM_TEAM_REQUIRED);
  if (typeof q !== "string") return fail(COLLECTION_INVALID_FORM);
  return list_candidates(clamp_to_limit(normalizeText(q), COLLECTION_SEARCH_MAX));
}

/** Ürün işleminin gövdesi: hata metni döner, başarıda `null`. */
type ProductChange = (collection_id: string) => Promise<string | null>;

/**
 * Ürün işlemlerinin ortak akışı: yetki → kimlikler → koleksiyon Tema mı → değişiklik → güncel liste.
 * Hatada da güncel liste döner; ekran kayıtlı hâli gösterir.
 */
async function run_product_change(
  collection_id: string,
  product_ids: readonly unknown[],
  change: ProductChange,
): Promise<CollectionProductResult> {
  if (!(await isProgramTeam())) return { ok: false, error: PROGRAM_TEAM_REQUIRED };
  if (!is_uuid(collection_id) || !product_ids.every(is_uuid)) {
    return { ok: false, error: COLLECTION_INVALID_FORM };
  }
  const collection = await get_collection(collection_id);
  if (!collection.ok) return { ok: false, error: collection.error };
  if (!collection.data) return { ok: false, error: COLLECTION_STALE_ERROR };
  if (collection.data.kind !== "theme") return { ok: false, error: COLLECTION_NOT_THEME };

  return finish_product_change(collection.data, await change(collection_id));
}

async function finish_product_change(
  collection: CollectionDetail,
  error: string | null,
): Promise<CollectionProductResult> {
  revalidatePath(COLLECTION_PATH(collection.id));
  expireShowcaseCollections({ id: collection.id });
  const contents = await list_collection_items(collection);
  if (error !== null) {
    return { ok: false, error, contents: contents.ok ? contents.data : undefined };
  }
  return contents.ok ? { ok: true, contents: contents.data } : { ok: false, error: contents.error };
}

/** Yayındaki ürünü sona ekler. Zaten ekliyse liste değişmez (mükerrer tıklama hata değildir). */
export async function add_collection_product(
  collection_id: string,
  product_id: string,
): Promise<CollectionProductResult> {
  return run_product_change(collection_id, [product_id], async () => {
    const rows = await list_positions(collection_id);
    if (!rows.ok) return rows.error;
    if (rows.data.some((row) => row.product_id === product_id)) return null;

    const { error } = await (
      await marketplace()
    )
      .from("collection_products")
      .insert({ collection_id, product_id, position: next_position(rows.data) });
    if (!error) return null;
    if (error.code === CHECK_VIOLATION) return COLLECTION_PRODUCT_NOT_PUBLISHED;
    if (error.code === UNIQUE_VIOLATION) return COLLECTION_PRODUCTS_CHANGED;
    return error_message("collection_products.insert", error, COLLECTION_PRODUCT_FAILED);
  });
}

export async function remove_collection_product(
  collection_id: string,
  product_id: string,
): Promise<CollectionProductResult> {
  return run_product_change(collection_id, [product_id], async () => {
    const { error } = await (
      await marketplace()
    )
      .from("collection_products")
      .delete()
      .eq("collection_id", collection_id)
      .eq("product_id", product_id);
    return error
      ? error_message("collection_products.delete", error, COLLECTION_PRODUCT_FAILED)
      : null;
  });
}

/**
 * Ürünü `before_id`'nin önüne, `null` ise sona taşır (AC-8.1.1-02). Güncellemeler `plan_move`
 * sırasıyla tek tek yazılır; yarıda kalan işlem kayıtlı sırayı bozmaz (ordering.ts).
 */
export async function move_collection_product(
  collection_id: string,
  product_id: string,
  before_id: string | null,
): Promise<CollectionProductResult> {
  const ids = before_id === null ? [product_id] : [product_id, before_id];
  return run_product_change(collection_id, ids, async () => {
    const rows = await list_positions(collection_id);
    if (!rows.ok) return rows.error;
    const changes = plan_move(rows.data, product_id, before_id);
    if (!changes) return COLLECTION_PRODUCTS_CHANGED;

    const db = await marketplace();
    for (const change of changes) {
      const { data, error } = await db
        .from("collection_products")
        .update({ position: change.position })
        .eq("collection_id", collection_id)
        .eq("product_id", change.product_id)
        .select("product_id");
      if (error?.code === UNIQUE_VIOLATION) return COLLECTION_PRODUCTS_CHANGED;
      if (error) {
        return error_message("collection_products.update", error, COLLECTION_PRODUCT_FAILED);
      }
      if (data.length === 0) return COLLECTION_PRODUCTS_CHANGED;
    }
    return null;
  });
}

/**
 * Ürünün bu koleksiyondaki küratör notunu yazar; boş metin notu siler (AC-8.1.3-02, -03). Not her
 * türde yazılabilir, inceleme gerektirmez; işlem kaydını veritabanı tetikleyicisi tutar (AC-8.1.3-04).
 *
 * `expected`: ekranın bildiği kayıtlı not. Araya başka not girdiyse üstüne yazılmaz. Sprint, Dönem ve
 * Akıllı'da ürünün satırı olmayabilir; ilk notta açılır. `upsert` kullanılmaz: kimlik kolonlarında
 * güncelleme izni yoktur.
 */
export async function set_curator_note(
  collection_id: string,
  product_id: string,
  note: string,
  expected: string | null,
): Promise<CollectionProductResult> {
  if (!(await isProgramTeam())) return { ok: false, error: PROGRAM_TEAM_REQUIRED };
  if (
    !is_uuid(collection_id) ||
    !is_uuid(product_id) ||
    typeof note !== "string" ||
    (expected !== null && typeof expected !== "string")
  ) {
    return { ok: false, error: COLLECTION_INVALID_FORM };
  }
  const validation = validate_curator_note(note);
  if (!validation.ok) return { ok: false, error: validation.error };

  const collection = await get_collection(collection_id);
  if (!collection.ok) return { ok: false, error: collection.error };
  if (!collection.data) return { ok: false, error: COLLECTION_STALE_ERROR };
  const contents = await list_collection_items(collection.data);
  if (!contents.ok) return { ok: false, error: contents.error };
  const product = contents.data.items.find((item) => item.id === product_id);
  if (!product) return { ok: false, error: CURATOR_NOTE_NOT_MEMBER, contents: contents.data };
  // Mükerrer gönderim: istenen not zaten kayıtlı, yeni işlem kaydı açılmaz.
  if (product.curator_note === validation.note) return { ok: true, contents: contents.data };
  if (product.curator_note !== expected) {
    return { ok: false, error: CURATOR_NOTE_CHANGED, contents: contents.data };
  }

  return finish_product_change(
    collection.data,
    await write_curator_note(collection.data, product_id, validation.note, expected),
  );
}

async function write_curator_note(
  collection: CollectionDetail,
  product_id: string,
  curator_note: string | null,
  expected: string | null,
): Promise<string | null> {
  const db = await marketplace();
  const update = db
    .from("collection_products")
    .update({ curator_note })
    .eq("collection_id", collection.id)
    .eq("product_id", product_id);
  const { data, error } = await (
    expected === null ? update.is("curator_note", null) : update.eq("curator_note", expected)
  ).select("product_id");
  if (error) return error_message("curator_note.update", error, CURATOR_NOTE_FAILED);
  if (data.length > 0) return null;
  // Tema'da satırın olmaması ürünün bu sırada çıkarıldığını gösterir.
  if (expected !== null || collection.kind === "theme") return CURATOR_NOTE_CHANGED;

  const inserted = await db
    .from("collection_products")
    .insert({ collection_id: collection.id, product_id, curator_note });
  if (!inserted.error) return null;
  if (inserted.error.code === UNIQUE_VIOLATION) return CURATOR_NOTE_CHANGED;
  return error_message("curator_note.insert", inserted.error, CURATOR_NOTE_FAILED);
}

/**
 * Gömme iznini açar ya da kapatır (T-131 · US-8.2.3). Yalnızca bu kolon, ekranın bildiği sürüme
 * (`updated_at`) koşullu yazılır; istenen değer açıkça gelir. Kapatılınca gömmeler sonraki açılışta
 * bilgilendirme gösterir.
 */
export async function set_collection_embed(
  collection_id: string,
  version: string,
  allow_embed: boolean,
): Promise<CollectionEmbedResult> {
  if (!(await isProgramTeam())) return { ok: false, error: PROGRAM_TEAM_REQUIRED };
  if (
    !is_uuid(collection_id) ||
    typeof version !== "string" ||
    !is_timestamp(version) ||
    typeof allow_embed !== "boolean"
  ) {
    return { ok: false, error: COLLECTION_INVALID_FORM };
  }
  const { data, error } = await (
    await marketplace()
  )
    .from("collections")
    .update({ allow_embed })
    .eq("id", collection_id)
    .eq("updated_at", version)
    .select("allow_embed, updated_at")
    .maybeSingle();
  if (error) {
    return {
      ok: false,
      error: error_message("collections.allow_embed", error, COLLECTION_EMBED_FAILED),
    };
  }
  if (!data) return { ok: false, error: COLLECTION_STALE_ERROR };
  revalidatePath(COLLECTION_PATH(collection_id));
  expireShowcaseCollections({ id: collection_id });
  return { ok: true, allow_embed: data.allow_embed, updated_at: data.updated_at };
}
