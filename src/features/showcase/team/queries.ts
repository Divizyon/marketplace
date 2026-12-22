import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { signAvatarKeys } from "@/shared/participant-profile/avatar-urls";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { TEAM_IMAGE_BUCKET } from "@/shared/team/bucket";
import { team_schema } from "@/shared/team/database";
import { category_label } from "../other-category";
import {
  listPublicCoverUrls,
  listShowcaseCategories,
  PAGE_SIZE,
  toShowcasePage,
  withLogoIcons,
  type PublishedRow,
} from "../queries";
import type {
  PublicTeam,
  TeamMember,
  TeamMemberList,
  TeamPeriod,
  TeamProductPage,
  TeamQuery,
  TeamSummaryData,
} from "./types";

/**
 * Ekip sayfasının ziyaretçi okumaları (T-118 · US-7.3.1, T-120 · US-7.3.3), oturum gerekmez.
 * Yalnız herkese açık görünümler okunur; hepsi veritabanında Yayında ve Arşivlendi ürünlerle
 * sınırlıdır (AC-7.3.3-04). Açık ürünü olmayan ekip `public_teams`'te yoktur (AC-7.3.1-04).
 */

const LOAD_FAILED = "Ekip sayfası şu an yüklenemiyor. Birazdan tekrar deneyin.";
const TOP_TECHNOLOGIES = 5;
const PRODUCT_COLUMNS =
  "id, slug, name, summary, category, maturity, platform, platforms, published_at, updated_at, status, period_id" as const;

function read_failure(scope: string, error: { code?: string; message: string }): Result<never> {
  console.error(`[showcase/team] ${scope}:`, error.code, error.message);
  return fail(LOAD_FAILED);
}

/** Ekip yoksa ya da açık ürünü kalmadıysa `null`; ikisi ayırt edilmez. Metadata ile sayfa paylaşır. */
export const get_public_team = cache(async (slug: string): Promise<Result<PublicTeam | null>> => {
  const supabase = await createClient();
  const { data, error } = await team_schema(supabase)
    .from("public_teams")
    .select("id, slug, name, logo_path, cover_path, story, is_active, product_count")
    .eq("slug", slug)
    .maybeSingle();
  if (error) return read_failure("public_teams", error);
  // Görünüm kolonları tiplerde null olabilir; tabloda bu alanlar zorunludur.
  if (!data?.id || !data.slug || !data.name) return ok(null);
  return ok({
    id: data.id,
    slug: data.slug,
    name: data.name,
    logo_path: data.logo_path,
    cover_path: data.cover_path,
    story: data.story?.trim() || null,
    is_active: data.is_active === true,
    product_count: data.product_count ?? 0,
  });
});

/** Logo ve kapak için kısa ömürlü adresler. Görsel süstür: imzalanamazsa `null` döner, sayfa açılır. */
export async function sign_team_images(
  team: Pick<PublicTeam, "logo_path" | "cover_path">,
): Promise<{ logo_url: string | null; cover_url: string | null }> {
  const { logo_path, cover_path } = team;
  const keys = [logo_path, cover_path].filter((path) => path !== null);
  if (keys.length === 0) return { logo_url: null, cover_url: null };
  const urls = await signStorageKeys(await createClient(), keys, TEAM_IMAGE_BUCKET);
  return {
    logo_url: (logo_path && urls.get(logo_path)) || null,
    cover_url: (cover_path && urls.get(cover_path)) || null,
  };
}

/** Ekibin dönemleri, en yeni önce. */
export async function list_team_periods(team_id: string): Promise<Result<TeamPeriod[]>> {
  const supabase = await createClient();
  const { data, error } = await team_schema(supabase)
    .from("public_team_periods")
    .select("period_id, period_name, ends_on, product_count, member_count")
    .eq("team_id", team_id)
    .order("starts_on", { ascending: false });
  if (error) return read_failure("public_team_periods", error);
  return ok(
    data.flatMap(({ period_id, period_name, ends_on, product_count, member_count }) =>
      period_id && period_name && ends_on
        ? [
            {
              id: period_id,
              name: period_name,
              ends_on,
              product_count: product_count ?? 0,
              member_count: member_count ?? 0,
            },
          ]
        : [],
    ),
  );
}

/** Olgunluk dağılımı (sözlük sırasıyla) ve en çok kullanılan teknolojiler (AC-7.3.3-02). */
export async function get_team_summary(team_id: string): Promise<Result<TeamSummaryData>> {
  const supabase = await createClient();
  const db = team_schema(supabase);
  const [maturity, technologies] = await Promise.all([
    db
      .from("public_team_maturity")
      .select("maturity, label, product_count")
      .eq("team_id", team_id)
      .order("position"),
    db
      .from("public_team_technologies")
      .select("technology_code, label, product_count")
      .eq("team_id", team_id)
      .order("product_count", { ascending: false })
      .order("position")
      .order("label")
      .limit(TOP_TECHNOLOGIES),
  ]);
  if (maturity.error) return read_failure("public_team_maturity", maturity.error);
  if (technologies.error) return read_failure("public_team_technologies", technologies.error);
  return ok({
    maturity: maturity.data.flatMap(({ maturity: code, product_count }) =>
      code && Object.hasOwn(MATURITY_LABELS, code)
        ? [
            {
              code: code as Maturity,
              label: MATURITY_LABELS[code as Maturity],
              count: product_count ?? 0,
            },
          ]
        : [],
    ),
    technologies: technologies.data.flatMap(({ technology_code, label, product_count }) =>
      technology_code && label ? [{ code: technology_code, label, count: product_count ?? 0 }] : [],
    ),
  });
}

/**
 * Üyeler, ada göre. Adı dönmeyen satır yalnız sayıya girer (AC-7.3.1-03). Fotoğraflar tek
 * seferde imzalanır; imza alınamazsa `avatar_url` boş kalır ve robot çizilir (T-197).
 */
export async function list_team_members(team_id: string): Promise<Result<TeamMemberList>> {
  const supabase = await createClient();
  const { data, error } = await team_schema(supabase)
    .from("public_team_members")
    .select("profile_user_id, name, surname, avatar_url, display_name")
    .eq("team_id", team_id);
  if (error) return read_failure("public_team_members", error);

  const photos = await signAvatarKeys(
    supabase,
    data.flatMap((row) => (row.profile_user_id && row.avatar_url ? [row.avatar_url] : [])),
  );
  const members: TeamMember[] = [];
  let hidden_count = 0;
  for (const row of data) {
    const profile_name = [row.name, row.surname].filter(Boolean).join(" ").trim();
    if (row.profile_user_id && profile_name) {
      members.push({
        name: profile_name,
        profile_id: row.profile_user_id,
        avatar_url: row.avatar_url ? (photos.get(row.avatar_url) ?? null) : null,
      });
    } else if (row.display_name?.trim()) {
      members.push({ name: row.display_name.trim(), profile_id: null, avatar_url: null });
    } else {
      hidden_count += 1;
    }
  }
  members.sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return ok({ members, hidden_count });
}

/**
 * Ekibin ürünlerinden bir sayfa (AC-7.3.1-02): Yayında olanlar en yeni üstte, arşivlenenler sonda.
 * Sonraki sayfanın varlığı için bir fazla satır istenir (vitrin listesiyle aynı sözleşme).
 */
export async function list_team_products(
  team_slug: string,
  { period, page }: TeamQuery,
  periods: readonly TeamPeriod[],
): Promise<Result<TeamProductPage>> {
  const supabase = await createClient();
  const db = team_schema(supabase);
  const from = (page - 1) * PAGE_SIZE;
  let query = db.from("public_products").select(PRODUCT_COLUMNS).eq("team_slug", team_slug);
  if (period) query = query.eq("period_id", period);
  const [rows, platforms, categories] = await Promise.all([
    query
      // Yalnız iki durum döner; "published" alfabetik olarak "archived"dan sonradır.
      .order("status", { ascending: false })
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("id")
      .range(from, from + PAGE_SIZE),
    db.from("platforms").select("code, label").order("position"),
    listShowcaseCategories(),
  ]);
  // Sonuçların ötesindeki sayfa hata değildir, boş sayfadır.
  if (rows.error?.code === "PGRST103") return ok({ products: [], has_next_page: false });
  if (rows.error) return read_failure("public_products", rows.error);
  if (platforms.error) return read_failure("platforms", platforms.error);

  const list = toShowcasePage(
    // Görünüm kolonları tiplerde null olabilir; liste fonksiyonuyla aynı alanlardır.
    rows.data as PublishedRow[],
    platforms.data.map(({ code, label }) => ({ value: code, label })),
  );
  // Kapaklar süstür: okunamazsa yer tutucu çizilir (hata sorguda loglanır).
  const covers = await listPublicCoverUrls(list.products.map(({ id }) => id));
  // Ekip kartında yalnız ikon var: logo varsa logo, yoksa kapak (T-156).
  const icons = covers.ok ? await withLogoIcons(covers.data) : null;
  const labels = new Map(
    (categories.ok ? categories.data : []).map(({ value, label }) => [value, label]),
  );
  const row_by_id = new Map(rows.data.map((row) => [row.id, row]));
  const period_names = new Map(periods.map(({ id, name }) => [id, name]));

  return ok({
    has_next_page: list.hasNextPage,
    products: list.products.map((product) => {
      const row = row_by_id.get(product.id);
      const period_name = row?.period_id ? period_names.get(row.period_id) : undefined;
      return {
        ...product,
        category_code: product.category,
        category: category_label(product.category, labels.get(product.category)),
        archived: row?.status === "archived",
        cover_url: icons?.get(product.id) ?? null,
        // Dönem etiketi düz metindir (vitrinde `?period=` adresi yok, 21 Ara kararı).
        period: row?.period_id && period_name ? { name: period_name } : null,
      };
    }),
  });
}
