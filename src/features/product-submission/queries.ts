import "server-only";
import { cache } from "react";
import type { Tables } from "@/lib/database.types";
import type { ProductStatus } from "@/shared/product-status";
import { createClient } from "@/lib/supabase/server";
import { listPeriods } from "@/shared/periods/queries";
import { listStartedSprints } from "@/shared/sprints/queries";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories } from "@/shared/units/server";
import { isRejected, PAGE_SIZE, type ListParams } from "./my-products";
import { getLatestRejectedRevision, getOpenRevision } from "./revision-queries";
import { LIVE_ELIGIBLE_LINK_TYPES } from "./schemas";
import { isRejectionStale } from "./status-bar";
import type {
  MyProductsPage,
  ProductFormOptions,
  ProductPeriodView,
  RejectionDecision,
  SelectOption,
  StatusBarData,
} from "./types";
import type { WorkProduct } from "./work-summary";

// product_members!inner: yalnızca kullanıcının üyesi olduğu ürünler (AC-1.1.3-01).
const COLUMNS =
  "id, name, category, status, rejection_reason, updated_at, product_members!inner(user_id)" as const;

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Ürünlerin ikon adresleri: logo varsa logo, yoksa kapak (T-156). Süstür: okunamayan ya da
 * imzalanamayan ikon `null` olur, hata loglanır. Yetki: çağıran yalnız okuma hakkı doğrulanmış
 * ürünleri verir; imza bundan sonra üretilir.
 */
async function sign_product_icons(
  supabase: ServerClient,
  ids: string[],
): Promise<Map<string, string | null>> {
  if (ids.length === 0) return new Map();
  const covers = await supabase
    .schema("marketplace")
    .from("product_images")
    .select("product_id, storage_key, kind")
    .in("kind", ["cover", "logo"])
    .in("product_id", ids)
    // Ürün başına tek kapak beklenir; birden fazlaysa sonuç her istekte aynı olsun diye sıralı.
    .order("position")
    .order("created_at", { ascending: false });
  if (covers.error) console.error("[product-submission] ürün ikonları:", covers.error.message);
  const key_by_product = new Map<string, string>();
  const logo_products = new Set<string>();
  // Aynı türde ilk satır kazanır.
  for (const c of covers.data ?? []) {
    const current = key_by_product.get(c.product_id);
    if (!current || (c.kind === "logo" && !logo_products.has(c.product_id))) {
      key_by_product.set(c.product_id, c.storage_key);
      if (c.kind === "logo") logo_products.add(c.product_id);
    }
  }
  // Beklenmedik istisna listeyi düşürmez, kartlar yer tutucuyla çıkar.
  let urls = new Map<string, string | null>();
  try {
    urls = await signStorageKeys(supabase, [...key_by_product.values()]);
  } catch (e) {
    console.error("[product-submission] ürün ikonları imza:", e);
  }
  return new Map([...key_by_product].map(([id, key]) => [id, urls.get(key) ?? null]));
}

/**
 * Karşılama kartındaki satırların ikonları (T-198). Kimlikler `read_work_products` ya da
 * `read_waiting_queue` sonucundan gelir; ikisi de oturum ve yetkiyle okunur.
 */
export async function read_product_icons(ids: string[]): Promise<Map<string, string | null>> {
  return ids.length === 0 ? new Map() : sign_product_icons(await createClient(), ids);
}

const WORK_COLUMNS =
  "id, name, slug, status, rejection_reason, updated_at, product_members!inner(user_id), product_revisions(status)" as const;

/**
 * Kişinin silinmemiş bütün ürünleri, yalnız iş özetinin kolonlarıyla (T-198): tek sorgu, görsel ve
 * sözlük okunmaz. Her sayfada çalışır; aynı istekte tek sonuç paylaşılır (`cache`).
 * `user_id` çağıranın aldığı oturum kullanıcısıdır; üyelik süzmesi liste kapsamıdır (listMyProducts).
 */
export const read_work_products = cache(async (user_id: string): Promise<Result<WorkProduct[]>> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(WORK_COLUMNS)
    .eq("is_deleted", false)
    .eq("product_members.user_id", user_id)
    // Gömülü satırları süzer, ürünü elemez: yalnız bekleyen revizyon gelir.
    .eq("product_revisions.status", "pending");
  if (error) {
    console.error("[product-submission] read_work_products:", error.message);
    return fail("Ürünleriniz şu an yüklenemiyor.");
  }
  return ok(
    data.map((p) => ({
      id: p.id,
      name: p.name?.trim() ?? "",
      slug: p.slug,
      status: p.status as ProductStatus,
      rejection_reason: p.rejection_reason,
      updated_at: p.updated_at,
      has_pending_revision: p.status === "published" && p.product_revisions.length > 0,
    })),
  );
});

/**
 * Ürünlerim listesi (AC-1.1.3-01…04): silinmemiş, en son güncellenen üstte, 20'lik sayfa.
 *
 * Üyelik süzmesi liste kapsamıdır, yetki kontrolü değil; `userId` sayfada `requireUser`'dan gelir.
 */
export async function listMyProducts(
  userId: string,
  { status, page }: ListParams,
): Promise<Result<MyProductsPage>> {
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;

  let query = supabase
    .schema("marketplace")
    .from("products")
    .select(COLUMNS, { count: "exact" })
    .eq("is_deleted", false)
    .eq("product_members.user_id", userId)
    .order("updated_at", { ascending: false })
    .order("id") // sayfalama kaymasın diye ikinci sıralama
    .range(from, from + PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);

  const { data, count, error } = await query;
  if (error) {
    console.error("[product-submission] listMyProducts:", error.message);
    return fail("Ürünleriniz şu an yüklenemiyor.");
  }

  // Yayındaki ürünlerden incelemede bekleyen revizyonu olanlar (AC-1.1.3-03).
  const publishedIds = data.filter((p) => p.status === "published").map((p) => p.id);
  const pending = new Set<string>();
  if (publishedIds.length > 0) {
    const revisions = await supabase
      .schema("marketplace")
      .from("product_revisions")
      .select("product_id")
      .eq("status", "pending")
      .in("product_id", publishedIds);
    if (revisions.error) {
      console.error("[product-submission] listMyProducts revisions:", revisions.error.message);
      return fail("Ürünleriniz şu an yüklenemiyor.");
    }
    revisions.data.forEach((r) => pending.add(r.product_id));
  }

  // Kapak küçük görseli ve kategori okunur adı. İkisi de süstür: okunamazsa liste çalışır
  // (kapaksız kart yer tutucu, kategori kodla görünür), hata loglanır.
  const db = supabase.schema("marketplace");
  const ids = data.map((p) => p.id);
  // Yetki: liste zaten kullanıcının üyesi olduğu ürünlerle sınırlı; imza bundan sonra üretilir.
  const [icons, categories] = await Promise.all([
    sign_product_icons(supabase, ids),
    db.from("categories").select("code, label"),
  ]);
  if (categories.error)
    console.error("[product-submission] listMyProducts categories:", categories.error.message);
  const label_by_code = new Map((categories.data ?? []).map((c) => [c.code, c.label]));

  return ok({
    total: count ?? data.length,
    items: data.map((p) => ({
      id: p.id,
      // Taslakta ad henüz boş olabilir (şema v1: nullable).
      name: p.name ?? "",
      category: label_by_code.get(p.category ?? "") ?? p.category ?? "",
      cover_url: icons.get(p.id) ?? null,
      // Üretilen tipte check kısıtlı kolon string gelir; değer kümesini veritabanı kısıtı garanti eder.
      status: p.status as ProductStatus,
      updated_at: p.updated_at,
      isRejected: isRejected(p.status as ProductStatus, p.rejection_reason),
      hasPendingRevision: pending.has(p.id),
    })),
  });
}

/**
 * Kayıt formunun seçenekleri (AC-1.1.1-02). Değerler koda yazılmaz; marketplace sözlük tablolarından
 * ve partners tablosundan okunur. Okuma kalıbı: showcase/queries.ts.
 */
export async function listProductFormOptions(): Promise<Result<ProductFormOptions>> {
  const supabase = await createClient();
  // Sprint listesi (T-001) ayrı okunur: okunamazsa form yine açılır, alan hata metni gösterir.
  const sprintsPromise = listStartedSprints(supabase);
  const db = supabase.schema("marketplace");
  const dictionary = (table: "platforms" | "sources" | "technologies") =>
    db.from(table).select("code, label").order("position");

  const [categories, platforms, sources, technologies, partners, maturityLevels] =
    await Promise.all([
      // Birimli kategori sözlüğü (T-145): pasifler de gelir, form süzer.
      listUnitCategories(),
      dictionary("platforms"),
      dictionary("sources"),
      dictionary("technologies"),
      db.from("partners").select("id, name").order("name"),
      // AC-1.4.1-01: seviyeler ve açıklamaları; açıklama boş olabilir.
      db.from("maturity_levels").select("code, label, description").order("position"),
    ]);

  const failed = [platforms, sources, technologies, partners, maturityLevels].find((r) => r.error);
  if (!categories.ok) return fail("Form seçenekleri şu an yüklenemiyor.");
  if (failed?.error) {
    console.error("[product-submission] listProductFormOptions:", failed.error.message);
    return fail("Form seçenekleri şu an yüklenemiyor.");
  }

  const toOptions = (rows: { code: string; label: string }[] | null): SelectOption[] =>
    (rows ?? []).map((r) => ({ value: r.code, label: r.label }));

  const sprints = await sprintsPromise;
  return ok({
    sprints: sprints.ok ? sprints.data : null,
    categories: categories.data.map((c) => ({
      value: c.code,
      label: c.label,
      unit: c.unit,
      isActive: c.isActive,
    })),
    platforms: toOptions(platforms.data),
    sources: toOptions(sources.data),
    technologies: toOptions(technologies.data),
    partners: (partners.data ?? []).map((p) => ({ value: p.id, label: p.name })),
    maturity_levels: (maturityLevels.data ?? []).map((m) => ({
      value: m.code,
      label: m.label,
      description: m.description?.trim() || null,
    })),
  });
}

/**
 * Üründe "Yayında" olgunluk seviyesini açan bağlantı var mı (AC-1.4.1-02): `live_demo`, `app_store`
 * ya da `play_store` türünde bir `product_links` satırı. `check_status` aranmaz (şema belgesi v1).
 * Oturumla çalışır (RLS); yetki kontrolü çağıranda yapılır. Okuma hatası `fail` döner: kural
 * belirsizken "Yayında" kabul edilmez.
 */
export async function hasLiveEligibleLink(productId: string): Promise<Result<boolean>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_links")
    .select("product_id")
    .eq("product_id", productId)
    .in("link_type", [...LIVE_ELIGIBLE_LINK_TYPES])
    .limit(1);
  if (error) {
    console.error("[product-submission] hasLiveEligibleLink:", error.message);
    return fail("Ürün bağlantıları şu an okunamadı.");
  }
  return ok(data.length > 0);
}

/**
 * Ürünün kayıtlı tanıtım videosu (`products.video_url`, T-157): Yeni Medya ve Animasyon'da bağlantı
 * maddesini karşılar ve "Yayında" olgunluğunu açar. Oturumla çalışır (RLS); yetki kontrolü
 * çağıranda yapılır. Okuma hatası `fail` döner: kural belirsizken video sayılmaz.
 */
export async function getProductVideoUrl(productId: string): Promise<Result<string | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select("video_url")
    .eq("id", productId)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] getProductVideoUrl:", error.message);
    return fail("Ürün bilgileri şu an okunamadı.");
  }
  return ok(data?.video_url ?? null);
}

/**
 * Formdaki salt okunur "Dönem" alanı (T-092 · US-6.3.1 · AC-6.3.1-01/02). `productId` yoksa yeni
 * ürün: bugünü içeren "Güncel Dönem" gösterilir (atama kayıtta veritabanında yapılır). Varsa
 * `products.period_id` (RLS: üye okur) ve adı `public_periods`'tan okunur. Silinmiş döneme bağlı
 * ürün (yalnızca ürün de silinmişse olur) dönemsiz sayılır. Okuma hatası formu düşürmez: `error`.
 */
export async function getProductPeriod(productId: string | null): Promise<ProductPeriodView> {
  const supabase = await createClient();
  if (productId === null) {
    const periods = await listPeriods(supabase);
    if (!periods.ok) return { kind: "error" };
    return { kind: "new", current: periods.data.find((p) => p.is_current)?.name ?? null };
  }

  const db = supabase.schema("marketplace");
  const product = await db
    .from("products")
    .select("period_id")
    .eq("id", productId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (product.error) {
    console.error("[product-submission] getProductPeriod:", product.error.message);
    return { kind: "error" };
  }
  const periodId = product.data?.period_id ?? null;
  if (periodId === null) return { kind: "unassigned" };

  const period = await db.from("public_periods").select("name").eq("id", periodId).maybeSingle();
  if (period.error) {
    console.error("[product-submission] getProductPeriod period:", period.error.message);
    return { kind: "error" };
  }
  return period.data?.name ? { kind: "assigned", name: period.data.name } : { kind: "unassigned" };
}

const EDIT_COLUMNS =
  "id, name, summary, description, category, platform, source, sprint_id, slug, partner_id, maturity, support_email, status, rejection_reason, rejected_fields, updated_at" as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProductForEdit = Pick<
  Tables<{ schema: "marketplace" }, "products">,
  | "id"
  | "name"
  | "summary"
  | "description"
  | "category"
  | "platform"
  | "source"
  | "sprint_id"
  | "slug"
  | "partner_id"
  | "maturity"
  | "support_email"
  | "rejection_reason"
  | "rejected_fields"
  | "updated_at"
> & { status: ProductStatus };

export type ProductEditLookup = { kind: "found"; product: ProductForEdit } | { kind: "not_found" };

/**
 * Düzenleme ekranı için ürün (US-1.1.2). Silinmiş ya da bulunamayan ürün `not_found`.
 * Yetki kontrolü çağıran sayfada `requireProductMember` ile yapılır; bu sorgu oturumla çalışır (RLS).
 */
export async function getProductForEdit(id: string): Promise<Result<ProductEditLookup>> {
  if (!UUID.test(id)) return ok({ kind: "not_found" }); // geçersiz id Postgres hatası üretmesin
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(EDIT_COLUMNS)
    .eq("id", id)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] getProductForEdit:", error.message);
    return fail("Ürün şu an yüklenemiyor.");
  }
  // status: check kısıtlı kolon, üretilen tipte string (listMyProducts'taki not).
  return ok(
    data
      ? { kind: "found", product: { ...data, status: data.status as ProductStatus } }
      : { kind: "not_found" },
  );
}

/**
 * Ürünün teknoloji etiketi kodları (US-1.1.2 · AC-1.1.2-01): düzenleme formu dolu açılsın diye.
 * Oturumla çalışır (RLS); yetki kontrolü çağıranda yapılır.
 */
export async function getProductTechnologies(productId: string): Promise<Result<string[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_technologies")
    .select("technology_code")
    .eq("product_id", productId);
  if (error) {
    console.error("[product-submission] getProductTechnologies:", error.message);
    return fail("Ürün teknolojileri şu an okunamadı.");
  }
  return ok(data.map((row) => row.technology_code));
}

/**
 * Ürünün platform kodları (T-001 · AC-1.1.1-01/02): `product_platforms` tablosundan okunur.
 */
export async function getProductPlatforms(
  productId: string,
  legacyPlatform: string | null = null,
): Promise<Result<string[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_platforms")
    .select("platform_code")
    .eq("product_id", productId);
  if (error) {
    console.error("[product-submission] getProductPlatforms:", error.message);
    return fail("Ürün platformları şu an okunamadı.");
  }
  const codes = (data ?? []).map((row) => row.platform_code);
  if (codes.length === 0 && legacyPlatform) return ok([legacyPlatform]);
  return ok(codes);
}

const STATUS_BAR_COLUMNS =
  "id, status, rejection_reason, rejected_fields, unpublish_reason" as const;

/**
 * İşlem kaydında en yeni kayıt: `created_at DESC, id DESC`. `action` verilirse yalnızca o eylem
 * aranır; verilmezse ürünün tüm kayıtlarının sonuncusu (oluşturma, ekip, olgunluk dahil).
 */
async function readLatestActionAt(
  productId: string,
  action?: string,
): Promise<Result<string | null>> {
  const supabase = await createClient();
  let query = supabase
    .schema("marketplace")
    .from("activity_log")
    .select("created_at")
    .eq("product_id", productId);
  if (action) query = query.eq("action", action);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] readLatestActionAt:", error.message);
    return fail("Ürünün işlem tarihi şu an okunamadı.");
  }
  return ok(data?.created_at ?? null);
}

/**
 * En son ret kararı: kim ve ne zaman (T-021 · AC-2.3.2-03). `revisionId` verilirse o revizyonun
 * `revision_rejected` kaydı, verilmezse başvurunun `rejected` kaydı; `created_at DESC, id DESC`.
 * Okuma hatası durum çubuğunu düşürmez: gerekçe yine gösterilir, kim/ne zaman satırı gizlenir.
 */
async function readLatestRejection(
  productId: string,
  revisionId?: string,
): Promise<RejectionDecision | null> {
  const supabase = await createClient();
  let query = supabase
    .schema("marketplace")
    .from("activity_log")
    .select("actor_id, created_at")
    .eq("product_id", productId);
  query = revisionId
    ? query.eq("action", "revision_rejected").eq("revision_id", revisionId)
    : query.eq("action", "rejected");
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] readLatestRejection:", error.message);
    return null;
  }
  return data ? { actor_id: data.actor_id, at: data.created_at } : null;
}

/** En son onaylanan revizyonun karar zamanı; bayat ret ayıklamak için (AC-2.4.1-04). */
async function readLatestApprovedAt(productId: string): Promise<Result<string | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_revisions")
    .select("decided_at")
    .eq("product_id", productId)
    .eq("status", "approved")
    .order("decided_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] readLatestApprovedAt:", error.message);
    return fail("Ürünün güncellemesi şu an yüklenemiyor.");
  }
  return ok(data?.decided_at ?? null);
}

/**
 * Yayındaki ürünün güncelleme bilgisi (AC-2.4.1-04). Açık revizyon varken önceki ret gösterilmez;
 * ret sonrası onaylanmış revizyon varsa ret bayattır, gösterilmez. Gösterilecek bir şey yoksa `null`.
 * Revizyon okumaları `revision-queries.ts`'ten yeniden kullanılır.
 */
async function readRevisionInfo(productId: string): Promise<Result<StatusBarData["revision"]>> {
  const [open, rejected, approvedAt] = await Promise.all([
    getOpenRevision(productId),
    getLatestRejectedRevision(productId),
    readLatestApprovedAt(productId),
  ]);
  if (!open.ok) return open;
  if (!rejected.ok) return rejected;
  if (!approvedAt.ok) return approvedAt;

  const last = rejected.data;
  const showRejection =
    open.data === null &&
    !!last?.rejection_reason?.trim() &&
    !isRejectionStale(last.decided_at, approvedAt.data);
  const last_rejection =
    showRejection && last?.rejection_reason
      ? {
          reason: last.rejection_reason,
          fields: last.rejected_fields,
          decision: await readLatestRejection(productId, last.id),
        }
      : null;
  const open_status = open.data?.status ?? null;
  return ok(open_status === "pending" || last_rejection ? { open_status, last_rejection } : null);
}

/**
 * Arşivlenen üründe `archive_product`, bekleyen revizyonu Taslak olarak korur ve `archived` kaydı
 * yazar (AC-2.5.1-04). Taslak revizyon varsa ürün ekibine gösterilecek bildirimin verisi.
 */
async function readArchiveNotice(
  productId: string,
): Promise<Result<StatusBarData["archive_notice"]>> {
  const [open, at] = await Promise.all([
    getOpenRevision(productId),
    readLatestActionAt(productId, "archived"),
  ]);
  if (!open.ok) return open;
  if (!at.ok) return at;
  return ok(open.data?.status === "draft" ? { at: at.data } : null);
}

/**
 * Durum çubuğunun verisi (T-022, T-023). Silinmiş ya da bulunamayan ürün için `null`.
 * Oturumla çalışır (RLS); yetki kontrolü çağıranda `requireProductMember` ile yapılır.
 * "Son işlem tarihi" ürünün tüm `activity_log` kayıtlarının sonuncusudur (T-022 sözleşmesi);
 * kaldırma tarihi yalnızca `unpublished` kayıtlarından okunur.
 */
export async function getProductStatusBar(
  productId: string,
): Promise<Result<StatusBarData | null>> {
  if (!UUID.test(productId)) return ok(null);
  const supabase = await createClient();
  const { data: product, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(STATUS_BAR_COLUMNS)
    .eq("id", productId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] getProductStatusBar:", error.message);
    return fail("Ürün durumu şu an yüklenemiyor.");
  }
  if (!product) return ok(null);
  // status: check kısıtlı kolon, üretilen tipte string (listMyProducts'taki not).
  const status = product.status as ProductStatus;

  const rejected = isRejected(status, product.rejection_reason) && !!product.rejection_reason;
  const [lastAction, removedAt, revision, rejectionDecision, archiveNotice] = await Promise.all([
    readLatestActionAt(productId),
    status === "unpublished" ? readLatestActionAt(productId, "unpublished") : ok(null),
    status === "published" ? readRevisionInfo(productId) : ok(null),
    rejected ? readLatestRejection(productId) : null,
    status === "archived" ? readArchiveNotice(productId) : ok(null),
  ]);
  if (!lastAction.ok) return lastAction;
  if (!removedAt.ok) return removedAt;
  if (!revision.ok) return revision;
  if (!archiveNotice.ok) return archiveNotice;

  return ok({
    status,
    last_action_at: lastAction.data,
    rejection:
      rejected && product.rejection_reason
        ? {
            reason: product.rejection_reason,
            fields: product.rejected_fields,
            decision: rejectionDecision,
          }
        : null,
    unpublish:
      status === "unpublished" ? { reason: product.unpublish_reason, at: removedAt.data } : null,
    revision: revision.data,
    archive_notice: archiveNotice.data,
  });
}
