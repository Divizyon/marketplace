/**
 * Çalışma anı doğrulama — GEÇİCİ olarak elle yazıldı.
 * Doğrulama kütüphanesi henüz seçilmedi (AGENTS.md · Açık konular). Seçildiğinde bu dosya o kütüphaneyle
 * yeniden yazılır; dışarıya açılan fonksiyon imzası aynı kalırsa çağıranlar etkilenmez.
 */
export type SignInInput = { email: string; password: string };

export type Validation<T> =
  { ok: true; data: T } | { ok: false; fieldErrors: Partial<Record<keyof T, string>> };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseSignInInput(formData: FormData): Validation<SignInInput> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fieldErrors: Partial<Record<keyof SignInInput, string>> = {};

  if (!EMAIL_PATTERN.test(email)) fieldErrors.email = "Geçerli bir e-posta girin.";
  if (password.length === 0) fieldErrors.password = "Şifre girin.";

  return Object.keys(fieldErrors).length
    ? { ok: false, fieldErrors }
    : { ok: true, data: { email, password } };
}

/**
 * Girişten sonra gidilecek adres yalnızca site içi bir yol olabilir (açık yönlendirme önlemi).
 * `next` yoksa ya da geçersizse Ürünlerim'e gidilir.
 */
const AFTER_SIGN_IN_PATH = "/products";

export function safeRedirectPath(value: unknown): string {
  if (typeof value !== "string") return AFTER_SIGN_IN_PATH;
  if (!value.startsWith("/") || value.startsWith("//")) return AFTER_SIGN_IN_PATH;
  // Tarayıcı tab ve satır sonlarını URL'den siler ("/\t/x" → "//x"); "\" da "/" sayılır. Boşluk ve
  // kontrol karakterleri hiç kabul edilmez.
  if (/[\\\s]/.test(value) || [...value].some((c) => c.charCodeAt(0) < 32 || c === "\x7f")) {
    return AFTER_SIGN_IN_PATH;
  }
  // Giriş sayfasının kendisine dönmek döngü olur.
  if (/^\/login(?:[/?#]|$)/.test(value)) return AFTER_SIGN_IN_PATH;
  return value;
}
