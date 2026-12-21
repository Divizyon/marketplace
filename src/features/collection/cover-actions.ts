"use server";

import { revalidatePath } from "next/cache";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseCollections } from "@/shared/cache/tags";
import { COLLECTION_COVER_FAILED, type CollectionCoverRemoval } from "./cover-rules";
import { remove_cover_file } from "./cover-upload";
import { COLLECTION_PATH } from "./paths";
import { is_timestamp, is_uuid } from "./schemas";
import { COLLECTION_INVALID_FORM, COLLECTION_STALE_ERROR } from "./types";

/**
 * Kapağı kaldırır (AC-8.1.1-01): önce koleksiyondan koşullu olarak çıkarır, sonra dosyayı siler.
 * Kullanılan dosya Storage kuralı gereği silinemez; sıra bu yüzden önemlidir.
 */
export async function remove_collection_cover(
  collection_id: unknown,
  version: unknown,
): Promise<CollectionCoverRemoval> {
  if (!(await isProgramTeam())) return { ok: false, error: PROGRAM_TEAM_REQUIRED };
  if (!is_uuid(collection_id) || typeof version !== "string" || !is_timestamp(version)) {
    return { ok: false, error: COLLECTION_INVALID_FORM };
  }
  const supabase = await createClient();
  const db = supabase.schema("marketplace");
  const current = await db
    .from("collections")
    .select("cover_path, updated_at")
    .eq("id", collection_id)
    .maybeSingle();
  if (current.error) return failure("collections.cover_path okuma", current.error.message);
  if (!current.data || current.data.updated_at !== version) {
    return { ok: false, error: COLLECTION_STALE_ERROR };
  }

  const saved = await db
    .from("collections")
    .update({ cover_path: null })
    .eq("id", collection_id)
    .eq("updated_at", version)
    .select("updated_at")
    .maybeSingle();
  if (saved.error) return failure("collections.cover_path", saved.error.message);
  if (!saved.data) return { ok: false, error: COLLECTION_STALE_ERROR };

  if (current.data.cover_path) await remove_cover_file(supabase, current.data.cover_path);
  revalidatePath(COLLECTION_PATH(collection_id));
  expireShowcaseCollections({ id: collection_id });
  return { ok: true, updated_at: saved.data.updated_at };
}

function failure(scope: string, message: string): CollectionCoverRemoval {
  console.error(`[collection] ${scope}:`, message);
  return { ok: false, error: COLLECTION_COVER_FAILED };
}
