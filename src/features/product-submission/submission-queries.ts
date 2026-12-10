import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ProductStatus } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { listProductLinks } from "./links-queries";
import type { ProductLink } from "./links-types";
import type { ChecklistField, TeamSummary } from "./submission-checklist";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Gönderim kontrolünün kayıtlı verisi (T-014 · AC-1.5.2-02). */
export type SubmissionCandidate = {
  status: ProductStatus;
  updated_at: string;
  fields: Record<ChecklistField, string | null>;
  links: ProductLink[];
  images: { kind: string }[];
  team: TeamSummary;
};

export type SubmissionLookup =
  { kind: "found"; product: SubmissionCandidate } | { kind: "not_found" };

/**
 * Gönderim adayı: ürünün durumu, sürümü, listedeki alanlar, bağlantılar, görsel türleri ve ekip
 * özeti (üye sayısı, rolü seçilmemiş üye sayısı). Silinmiş ya da bulunamayan ürün `not_found`. Oturumla çalışır (RLS); yetki
 * kontrolü çağıranda `requireProductMember` ile yapılır.
 */
export async function getSubmissionCandidate(id: string): Promise<Result<SubmissionLookup>> {
  if (!UUID.test(id)) return ok({ kind: "not_found" });
  const supabase = await createClient();
  const db = supabase.schema("marketplace");

  const [product, images, members, links] = await Promise.all([
    db
      .from("products")
      .select(
        "status, updated_at, name, summary, description, category, platform, source, slug, partner_id, sprint_id",
      )
      .eq("id", id)
      .eq("is_deleted", false)
      .maybeSingle(),
    db.from("product_images").select("kind").eq("product_id", id),
    db.from("product_members").select("project_role").eq("product_id", id),
    listProductLinks(id),
  ]);
  const error = product.error ?? images.error ?? members.error;
  if (error) {
    console.error("[product-submission] getSubmissionCandidate:", error.message);
    return fail("Ürün bilgileri şu an okunamadı.");
  }
  if (!links.ok) return links;
  if (!product.data) return ok({ kind: "not_found" });

  // sprint_id kayıtta sayı; liste alanları metin (formdan gelenle aynı biçim).
  const { status, updated_at, sprint_id, ...rest } = product.data;
  const fields = { ...rest, sprint_id: sprint_id === null ? null : String(sprint_id) };
  return ok({
    kind: "found",
    product: {
      // status: check kısıtlı kolon, üretilen tipte string (B-16).
      status: status as ProductStatus,
      updated_at,
      fields: fields satisfies Record<ChecklistField, string | null>,
      links: links.data,
      images: images.data ?? [],
      team: summarizeTeam(members.data ?? []),
    },
  });
}

function summarizeTeam(members: readonly { project_role: string | null }[]): TeamSummary {
  return {
    memberCount: members.length,
    missingRoleCount: members.filter((m) => !m.project_role?.trim()).length,
  };
}

/**
 * Düzenleme ekranındaki canlı liste için ekip özeti: üye sayısı ve proje rolü seçilmemiş üye
 * sayısı. Okuma hatası `fail` döner. Oturumla çalışır (RLS); yetki kontrolü çağıranda yapılır.
 */
export async function getTeamSummary(productId: string): Promise<Result<TeamSummary>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_members")
    .select("project_role")
    .eq("product_id", productId);
  if (error) {
    console.error("[product-submission] getTeamSummary:", error.message);
    return fail("Ürün ekibi şu an okunamadı.");
  }
  return ok(summarizeTeam(data));
}
