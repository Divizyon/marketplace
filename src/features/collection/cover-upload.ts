import "server-only";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { revalidateShowcaseCollections } from "@/shared/cache/tags";
import { read_crop } from "@/shared/images/crop-form";
import { process_image } from "@/shared/images/processing";
import { FORM_OVERHEAD_BYTES, IMAGE_FILE_MESSAGES, MAX_IMAGE_BYTES } from "@/shared/images/rules";
import { UPLOAD_MESSAGES } from "@/shared/images/upload";
import { SIGNED_URL_TTL_SECONDS, signStorageKeys } from "@/shared/product-images/signed-urls";
import {
  COLLECTION_COVER_BUCKET,
  COLLECTION_COVER_FAILED,
  COLLECTION_COVER_RULE,
  type CollectionCoverResponse,
} from "./cover-rules";
import { COLLECTION_PATH } from "./paths";
import { is_timestamp, is_uuid } from "./schemas";
import { COLLECTION_INVALID_FORM, COLLECTION_STALE_ERROR } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Outcome = { status: number; body: CollectionCoverResponse };

/** Formdaki alan adları; istemci (`CollectionCoverField`) aynı adları kullanır. */
export const COVER_FORM_FIELDS = { file: "file", version: "version" } as const;

/**
 * Kapak yükleme (AC-8.1.1-01, docs/kararlar.md · B-14). Sıra: oturum → Program Ekibi → boyut →
 * `process_image` (içerik, kırpma, EXIF temizliği) → bucket → koleksiyona koşullu yazma → eski
 * dosyanın silinmesi. Kapak yüklenince kaydedilir; yazma ekranın ortak sürümüne (`updated_at`)
 * koşulludur ve yeni sürüm döner, formdaki kaydedilmemiş girdiler korunur.
 */
export async function upload_collection_cover(
  collection_id: string,
  request: Request,
): Promise<Outcome> {
  if (!is_uuid(collection_id)) return failure(404, "Koleksiyon bulunamadı.");
  if (!(await getSessionUser())) return failure(401, UPLOAD_MESSAGES.unauthenticated);
  if (!(await isProgramTeam())) return failure(403, PROGRAM_TEAM_REQUIRED);

  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_IMAGE_BYTES + FORM_OVERHEAD_BYTES) {
    return failure(413, IMAGE_FILE_MESSAGES.tooLarge);
  }
  let form_data: FormData;
  try {
    form_data = await request.formData();
  } catch {
    return failure(400, COLLECTION_INVALID_FORM);
  }
  const file = form_data.get(COVER_FORM_FIELDS.file);
  const version = form_data.get(COVER_FORM_FIELDS.version);
  if (!(file instanceof File) || typeof version !== "string" || !is_timestamp(version)) {
    return failure(400, COLLECTION_INVALID_FORM);
  }
  if (file.size > MAX_IMAGE_BYTES) return failure(413, IMAGE_FILE_MESSAGES.tooLarge);

  const processed = await process_image(Buffer.from(await file.arrayBuffer()), {
    rule: COLLECTION_COVER_RULE,
    crop: read_crop(form_data),
  });
  if (!processed.ok) return failure(422, processed.error);

  const supabase = await createClient();
  const db = supabase.schema("marketplace");
  const current = await db
    .from("collections")
    .select("cover_path, updated_at")
    .eq("id", collection_id)
    .maybeSingle();
  if (current.error) return storage_failure("collections.cover_path okuma", current.error.message);
  if (!current.data || current.data.updated_at !== version) {
    return failure(409, COLLECTION_STALE_ERROR);
  }

  const path = `${collection_id}/${randomUUID()}.${processed.data.extension}`;
  const uploaded = await supabase.storage
    .from(COLLECTION_COVER_BUCKET)
    .upload(path, processed.data.buffer, {
      contentType: processed.data.contentType,
      upsert: false,
      // Önbellek imzalı adresin ömrünü aşmamalı (ADR v8 §4.3).
      cacheControl: String(SIGNED_URL_TTL_SECONDS),
    });
  if (uploaded.error) {
    console.error("[collection] kapak storage.upload:", uploaded.error.message);
    return failure(500, UPLOAD_MESSAGES.unexpected);
  }

  const saved = await db
    .from("collections")
    .update({ cover_path: path })
    .eq("id", collection_id)
    .eq("updated_at", version)
    .select("updated_at")
    .maybeSingle();
  if (saved.error || !saved.data) {
    // Kayda bağlanamayan dosya kalmasın.
    await remove_cover_file(supabase, path);
    if (saved.error) return storage_failure("collections.cover_path", saved.error.message);
    return failure(409, COLLECTION_STALE_ERROR);
  }

  if (current.data.cover_path) await remove_cover_file(supabase, current.data.cover_path);
  revalidatePath(COLLECTION_PATH(collection_id));
  revalidateShowcaseCollections({ id: collection_id });
  const urls = await sign_collection_covers(supabase, [path]);
  return {
    status: 201,
    body: {
      ok: true,
      image: { path, url: urls.get(path) ?? null },
      updated_at: saved.data.updated_at,
    },
  };
}

/**
 * Kapak dosyasını siler. Koleksiyon artık bu dosyayı kullanmıyor olmalıdır (Storage kuralı). Hata
 * akışı durdurmaz: kapak kayıttan çıkmıştır, kalan dosya yalnızca yer kaplar; loglanır.
 */
export async function remove_cover_file(supabase: Supabase, path: string): Promise<void> {
  const { error } = await supabase.storage.from(COLLECTION_COVER_BUCKET).remove([path]);
  if (error) console.error("[collection] kapak silinemedi:", error.message);
}

/**
 * Kapaklar için kısa ömürlü imzalı adres. Çağıran önce okuma yetkisini denetlemiş olmalıdır:
 * yönetim ekranında Program Ekibi, vitrinde `public_collections` (yalnız yayındaki koleksiyon).
 */
export function sign_collection_covers(
  supabase: Supabase,
  paths: readonly string[],
): Promise<Map<string, string | null>> {
  return signStorageKeys(supabase, paths, COLLECTION_COVER_BUCKET);
}

function storage_failure(scope: string, message: string): Outcome {
  console.error(`[collection] ${scope}:`, message);
  return failure(500, COLLECTION_COVER_FAILED);
}

function failure(status: number, error: string): Outcome {
  return { status, body: { ok: false, error } };
}
