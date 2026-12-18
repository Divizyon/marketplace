import "server-only";

/**
 * E-posta bildirimleri için sunucu ortam yapılandırması (T-020 / T-021, T-014).
 * `lib/env.ts` korumalı olduğu için burada okunur; istenirse `lib/env.ts`'e taşınabilir.
 */
export type EmailConfig = {
  resend_api_key: string | undefined;
  from: string | undefined;
  allowlist: ReadonlySet<string>;
  app_url: string | undefined;
  /** Program Ekibi'nin grup adresi: "incelemeye gönderildi" bildiriminin alıcısı (T-014). */
  review_notify_email?: string | undefined;
  /** Yalnız `VERCEL_ENV === "production"` iken true; aksi halde izin listesi uygulanır. */
  is_production: boolean;
};

export function parse_email_allowlist(raw: string | undefined): ReadonlySet<string> {
  if (!raw) return new Set();
  const entries = raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0);
  return new Set(entries);
}

export function normalize_app_url(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return undefined;
    return trimmed.replace(/\/+$/, "");
  } catch {
    return undefined;
  }
}

/** Kırpılır; boşsa ya da `@` içermiyorsa `undefined` (gönderim atlanır). */
export function normalize_notify_email(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed || !trimmed.includes("@")) return undefined;
  return trimmed;
}

export function is_production_email_env(
  vercel_env: string | undefined = process.env.VERCEL_ENV,
): boolean {
  return vercel_env === "production";
}

export function get_email_config(env_source: NodeJS.ProcessEnv = process.env): EmailConfig {
  return {
    resend_api_key: env_source.RESEND_API_KEY?.trim() || undefined,
    from: env_source.EMAIL_FROM?.trim() || undefined,
    allowlist: parse_email_allowlist(env_source.EMAIL_ALLOWLIST),
    app_url: normalize_app_url(env_source.APP_URL),
    review_notify_email: normalize_notify_email(env_source.REVIEW_NOTIFY_EMAIL),
    is_production: is_production_email_env(env_source.VERCEL_ENV),
  };
}
