import "server-only";
import { fail, ok, type Result } from "@/shared/result";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 5_000;

export const BOT_VERIFY_FAILED_MESSAGE =
  "Bot doğrulaması geçemedi. Lütfen tekrar dene.";

export type BotVerifier = (token: string) => Promise<Result<true>>;

export type TurnstileVerifyDeps = {
  secret_key?: string | undefined;
  fetch_fn?: typeof fetch;
};

/**
 * Cloudflare Turnstile sunucu doğrulaması (T-115 · AC-7.2.3-03).
 * `TURNSTILE_SECRET_KEY` yoksa veya boşsa doğrulama her zaman başarısız döner (sessiz geçiş yok).
 * `send_contact_request` RPC'sinden ÖNCE çağrılır; geçmezse RPC hiç çağrılmaz.
 */
export async function verifyTurnstileToken(
  token: string,
  deps: TurnstileVerifyDeps = {},
): Promise<Result<true>> {
  const secret =
    "secret_key" in deps ? deps.secret_key?.trim() : process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    console.warn("[participant-profile] turnstile_secret_missing");
    return fail(BOT_VERIFY_FAILED_MESSAGE);
  }

  const trimmedToken = token.trim();
  if (!trimmedToken) {
    return fail(BOT_VERIFY_FAILED_MESSAGE);
  }

  const fetchFn = deps.fetch_fn ?? fetch;
  try {
    const body = new URLSearchParams({
      secret,
      response: trimmedToken,
    });
    const response = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.error("[participant-profile] turnstile_http_error:", response.status);
      return fail(BOT_VERIFY_FAILED_MESSAGE);
    }

    const payload = (await response.json()) as { success?: unknown };
    if (payload.success === true) {
      return ok(true);
    }
    return fail(BOT_VERIFY_FAILED_MESSAGE);
  } catch (error) {
    console.error(
      "[participant-profile] turnstile_verify_error:",
      error instanceof Error ? error.message : "unknown",
    );
    return fail(BOT_VERIFY_FAILED_MESSAGE);
  }
}
