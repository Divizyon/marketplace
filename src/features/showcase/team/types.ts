import type { ProductCardPeriod } from "@/shared/product-card/ProductCard";
import type { Maturity } from "@/shared/product-status";
import type { ShowcaseProduct } from "../types";

/** Ekip sayfasının başlık bilgisi (AC-7.3.1-01). Yalnız herkese açık alanlar. */
export type PublicTeam = {
  id: string;
  slug: string;
  name: string;
  logo_path: string | null;
  cover_path: string | null;
  story: string | null;
  /** Programda mı? Değilse "Mezun ekip" rozeti ve son dönem gösterilir (AC-7.3.3-03). */
  is_active: boolean;
  /** Yayında ve Arşivlendi ürünlerin toplamı (AC-7.3.3-02, 04). */
  product_count: number;
};

/** Ekibin bir dönemi: zaman çizelgesi satırı ve dönem filtresi seçeneği. */
export type TeamPeriod = {
  id: string;
  name: string;
  ends_on: string;
  product_count: number;
  member_count: number;
};

/** Adresteki dönem filtresi ve sayfa; `period` ekibin dönemlerinden biridir, yoksa `null`. */
export type TeamQuery = { period: string | null; page: number };

export type TeamProduct = ShowcaseProduct & {
  category_code: string;
  archived: boolean;
  cover_url: string | null;
  period: ProductCardPeriod | null;
};

export type TeamProductPage = { products: TeamProduct[]; has_next_page: boolean };

/** Adıyla gösterilen üye. `profile_id` yalnız açık profilde doludur (AC-7.3.1-03). */
export type TeamMember = { name: string; profile_id: string | null; avatar_url: string | null };

/** `hidden_count`: profili kapalı ya da adı gizli üyeler, "ve N ekip üyesi". */
export type TeamMemberList = { members: TeamMember[]; hidden_count: number };

export type TeamSummaryData = {
  maturity: { code: Maturity; label: string; count: number }[];
  /** En çok kullanılan 5 teknoloji. */
  technologies: { code: string; label: string; count: number }[];
};
