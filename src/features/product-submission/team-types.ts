import type { FormState } from "@/shared/result";
import type { SelectOption } from "./types";

/** Ürün ekibindeki bir üye (US-1.3.1). */
export type ProductTeamMember = {
  user_id: string;
  /**
   * "Ad Soyad". Aktif katılımcı listesinde bulunmayan (ör. sonradan pasifleşen ya da 'katilimci'
   * rolü kalkan) üyede `null`;
   * ekranda "Ekip üyesi" yazılır. Adlar `ortak.users`'tan yalnızca katılımcı listesi fonksiyonuyla gelir.
   */
  name: string | null;
  project_role: string | null;
  /** project_roles sözlüğündeki Türkçe ad; rol yoksa `null`. */
  project_role_label: string | null;
  is_owner: boolean;
};

/** Ekip sayfasının verisi. */
export type ProductTeamView = {
  product: { id: string; name: string };
  members: ProductTeamMember[];
  /** Proje rolleri (AC-1.3.1-02), project_roles sözlüğünden, `position` sırasıyla. */
  roles: SelectOption[];
  /** Eklenebilecek aktif katılımcılar: ekipte olanlar çıkarılmış (AC-1.3.1-01). */
  candidates: SelectOption[];
  /**
   * Sayfayı açan kişinin bu üründeki yeri. YALNIZCA düğme görünürlüğü içindir; yetki her action'da
   * `lib/auth` ile ayrıca kontrol edilir.
   */
  viewer: { isOwner: boolean };
};

export type ProductTeamLookup = { kind: "found"; team: ProductTeamView } | { kind: "not_found" };

/** Ekip form alanları. */
export type TeamField = "user_id" | "project_role";

/** Ekip action'larının durumu (useActionState). */
export type TeamActionState = FormState & { fieldErrors?: Partial<Record<TeamField, string>> };
