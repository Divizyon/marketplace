import type { FormState } from "@/shared/result";

export type TeamImageKind = "logo" | "cover";

/** Kayıtlı ya da yeni yüklenen görsel. `url` kısa ömürlüdür; üretilemezse `null`. */
export type TeamImage = { path: string; url: string | null };

export type TeamIdentity = {
  id: string;
  name: string;
  is_active: boolean;
  /** Halka açık sayfanın adresi; açık ürünü olmayan ekibin sayfası yoktur (AC-7.3.1-04). */
  public_slug: string | null;
  logo: TeamImage | null;
  cover: TeamImage | null;
  story: string;
  /** Kaydın sürümü; kayıt yalnız bu sürüm değişmediyse yazılır (AC-7.3.2-04). */
  updated_at: string;
};

export type TeamIdentityField = "logo" | "cover" | "story";

/** `updated_at`: başarılı kaydın yeni sürümü; aynı ekranda ikinci kayıt bununla yapılır. */
export type IdentityFormState = FormState & { updated_at?: string };

export type IdentityInput = {
  expected_updated_at: string;
  logo_path: string | null;
  cover_path: string | null;
  story: string | null;
};

export type TeamActivity = {
  id: number;
  label: string;
  actor_name: string;
  created_at: string;
  /** Program Ekibi kaldırdıysa isteğe bağlı gerekçe. */
  reason: string | null;
  by_program_team: boolean;
};

export type MyTeam = { id: string; name: string };

export type TeamImageResponse = { ok: true; image: TeamImage } | { ok: false; error: string };
