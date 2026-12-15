export type ProfileVisibilityParseResult = { ok: true; is_public: boolean } | { ok: false };

/**
 * "Profilim herkese açık olsun" gönderiminin çalışma anı doğrulaması (T-109 · AC-7.2.1-01).
 * Yalnızca `"true"` ve `"false"` kabul edilir; başka her değer reddedilir.
 */
export function parseProfileVisibility(form_data: FormData): ProfileVisibilityParseResult {
  const raw = form_data.get("is_public");
  if (raw === "true") return { ok: true, is_public: true };
  if (raw === "false") return { ok: true, is_public: false };
  return { ok: false };
}
