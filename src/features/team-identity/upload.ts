import "server-only";
import { randomUUID } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import {
  require_team_identity_editor,
  TEAM_IDENTITY_EDITOR_REQUIRED,
} from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { process_image } from "@/shared/images/processing";
import { FORM_OVERHEAD_BYTES, IMAGE_FILE_MESSAGES, MAX_IMAGE_BYTES } from "@/shared/images/rules";
import { UPLOAD_MESSAGES } from "@/shared/images/upload";
import { SIGNED_URL_TTL_SECONDS, signStorageKeys } from "@/shared/product-images/signed-urls";
import { TEAM_IMAGE_BUCKET } from "@/shared/team/bucket";
import { TEAM_IMAGE_RULES } from "./rules";
import { INVALID_FORM, is_team_id, parse_team_image } from "./schemas";
import type { TeamImageResponse } from "./types";

type Outcome = { status: number; body: TeamImageResponse };

/**
 * Ekip logosu ya da kapağı yükleme (AC-7.3.2-02, docs/kararlar.md · B-14). Sıra: oturum → yetki →
 * boyut → `process_image` (içerik, kırpma, EXIF temizliği) → bucket. Yükleme ekibi DEĞİŞTİRMEZ:
 * dosya yolu döner, görsel formdaki "Kaydet" ile ekibe bağlanır (`save_team_identity`).
 */
export async function upload_team_image(team_id: string, request: Request): Promise<Outcome> {
  if (!is_team_id(team_id)) return failure(404, "Ekip bulunamadı.");
  if (!(await getSessionUser())) return failure(401, UPLOAD_MESSAGES.unauthenticated);
  try {
    await require_team_identity_editor(team_id);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof Error && error.message === TEAM_IDENTITY_EDITOR_REQUIRED) {
      return failure(403, TEAM_IDENTITY_EDITOR_REQUIRED);
    }
    console.error("[team-identity] yükleme yetkisi:", error);
    return failure(500, UPLOAD_MESSAGES.unexpected);
  }

  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_IMAGE_BYTES + FORM_OVERHEAD_BYTES) {
    return failure(413, IMAGE_FILE_MESSAGES.tooLarge);
  }
  let form_data: FormData;
  try {
    form_data = await request.formData();
  } catch {
    return failure(400, INVALID_FORM);
  }
  const parsed = parse_team_image(form_data);
  if (!parsed.ok) return failure(400, parsed.error);
  const { kind, file, crop } = parsed.data;
  if (file.size > MAX_IMAGE_BYTES) return failure(413, IMAGE_FILE_MESSAGES.tooLarge);

  const processed = await process_image(Buffer.from(await file.arrayBuffer()), {
    rule: TEAM_IMAGE_RULES[kind],
    crop,
  });
  if (!processed.ok) return failure(422, processed.error);

  const path = `${team_id}/${randomUUID()}.${processed.data.extension}`;
  const supabase = await createClient();
  const { error } = await supabase.storage
    .from(TEAM_IMAGE_BUCKET)
    .upload(path, processed.data.buffer, {
      contentType: processed.data.contentType,
      upsert: false,
      // Önbellek imzalı adresin ömrünü aşmamalı (ADR v8 §4.3).
      cacheControl: String(SIGNED_URL_TTL_SECONDS),
    });
  if (error) {
    console.error("[team-identity] storage.upload:", error.message);
    return error.status === 403
      ? failure(403, TEAM_IDENTITY_EDITOR_REQUIRED)
      : failure(500, UPLOAD_MESSAGES.unexpected);
  }
  const urls = await signStorageKeys(supabase, [path], TEAM_IMAGE_BUCKET);
  return { status: 201, body: { ok: true, image: { path, url: urls.get(path) ?? null } } };
}

function failure(status: number, error: string): Outcome {
  return { status, body: { ok: false, error } };
}
