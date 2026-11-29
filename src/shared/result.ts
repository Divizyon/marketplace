/**
 * Sonuç kalıbı: sorgular beklenen hatalarda exception FIRLATMAZ, Result döndürür.
 * TypeScript `ok` kontrolü olmadan veriye erişime izin vermez; hata durumu unutulamaz.
 *
 *   const r = await listPublishedProducts();
 *   if (!r.ok) return <ErrorMessage message={r.error} />;
 *   r.data // tip güvenli
 */
export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail(error: string): Result<never> {
  return { ok: false, error };
}

/** Server action + useActionState için ortak form durumu. */
export type FormState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Record<string, string | undefined>;
};

export const INITIAL_FORM_STATE: FormState = {};
