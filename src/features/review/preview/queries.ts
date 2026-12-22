import "server-only";
import { isProductMember, requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  MATURITY_LABELS,
  PRODUCT_STATUS_LABELS,
  type Maturity,
  type ProductStatus,
} from "@/shared/product-status";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { LINK_TYPES, type LinkType } from "@/shared/product-rules/links";
import {
  buildSubmissionChecklist,
  type ChecklistLink,
  type TeamSummary,
} from "@/shared/product-rules/submission-checklist";
import { listStartedSprints } from "@/shared/sprints/queries";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories } from "@/shared/units/server";
import { normalizeRevisionLinks } from "@/shared/revision/revision-diff";
import type {
  RevisionField,
  RevisionImage,
  RevisionValues,
} from "@/shared/revision/revision-fields";
import { toReviewChecklist } from "./checklist";
import { buildRevisionPreview } from "./revision-preview";
import { resolvePreviewState } from "./review-state";
import type { LinkCheckStatus, PreviewContent, PreviewLink, ReviewPreviewLookup } from "./types";

const LOAD_ERROR = "Önizleme şu an yüklenemiyor.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ana tablolar okunur, vitrin görünümleri değil: görünümler yalnızca yayındaki ürünleri içerir.
 * Hedef tasarımdaki `get_review_item` RPC'si dev'de yok (envanter v2.1); gelince buradaki okumalar
 * onunla değiştirilir. Görsel ve bağlantı okumalarının Program Ekibi RLS'i dev'de teyit bekliyor
 * (README · T-019): izin yoksa RLS satırları süzer ve liste boş döner.
 *
 * `platform`, `source`, `partner_id` ve teknolojiler kod olarak okunur; ekranda sözlükteki görünen
 * adlarıyla gösterilir. Revizyon karşılaştırması (`diffRevision`) kodlar üzerinden yapılır.
 */
const PRODUCT_COLUMNS =
  "id, slug, name, summary, description, category, platform, source, sprint_id, partner_id, support_email, status, maturity, updated_at, video_url, product_links(link_type, title, url, check_status, checked_at), product_images(id, kind, position, storage_key), product_technologies(technology_code), product_members(project_role)" as const;

const REVISION_COLUMNS = "id, status, submitted_at, updated_at, changes" as const;

/** Ürün düzenleme sayfasıyla aynı sıra: kapak önce, sonra galeri `position` sırasıyla, logo en sonda. */
const KIND_ORDER: Record<string, number> = { cover: 0, gallery: 1, logo: 2 };

function byKindThenPosition(
  a: { kind: string; position: number },
  b: { kind: string; position: number },
): number {
  if (a.kind !== b.kind) return (KIND_ORDER[a.kind] ?? 3) - (KIND_ORDER[b.kind] ?? 3);
  return a.position - b.position;
}

function isLinkType(value: string): value is LinkType {
  return (LINK_TYPES as readonly string[]).includes(value);
}

/**
 * Kontrol listesi için ekip özeti; yalnızca proje rolü okunur (ad, `is_owner` ve `ortak.users`
 * okunmaz). Her üründe bir Ürün Sahibi olduğundan 0 satır, Program Ekibi okumasının RLS ile
 * süzüldüğü anlamına gelir (dev'de teyit bekliyor): "okunamadı" (`null`), "üye yok" değil.
 */
function toTeamSummary(rows: readonly { project_role: string | null }[]): TeamSummary | null {
  if (rows.length === 0) return null;
  return {
    memberCount: rows.length,
    missingRoleCount: rows.filter((member) => !member.project_role).length,
  };
}

function isProductStatus(value: string): value is ProductStatus {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, value);
}

function toMaturity(value: string | null): Maturity | null {
  return value !== null && Object.hasOwn(MATURITY_LABELS, value) ? (value as Maturity) : null;
}

function toCheckStatus(value: string | null): LinkCheckStatus | null {
  return value === "ok" || value === "failed" ? value : null;
}

type DictionaryResult = {
  data: { code: string; label: string; position?: number }[] | null;
  error: { message: string } | null;
};

/** Sözlük okunamazsa önizleme diğer verilerle çalışır. */
function readDictionary(name: string, result: DictionaryResult) {
  if (result.error) console.error(`[review] getReviewPreview ${name}:`, result.error.message);
  return result.data ?? [];
}

type ContentWithoutLabels = Omit<
  PreviewContent,
  "platform_labels" | "partner_name" | "source_label" | "sprint_name" | "technology_labels"
>;

function toContent(values: RevisionValues): ContentWithoutLabels {
  return {
    name: values.name,
    summary: values.summary,
    description: values.description,
    category: values.category,
    support_email: values.support_email,
    video_url: values.video_url,
  };
}

/**
 * İnceleme önizlemesi (US-2.2.1). Yalnızca Program Ekibi (AC-2.2.1-02): yetki her okumadan önce
 * `lib/auth` ile denetlenir. Önizleme ürünü herkese açık yapmaz; hiçbir şey yazmaz.
 * `productId` = `products.id`. Silinmiş ya da bulunamayan ürün `not_found`.
 */
export async function getReviewPreview(productId: string): Promise<Result<ReviewPreviewLookup>> {
  await requireProgramTeam();
  if (!UUID.test(productId)) return ok({ kind: "not_found" });

  const supabase = await createClient();
  const db = supabase.schema("marketplace");

  const product = await db
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("id", productId)
    .eq("is_deleted", false)
    .maybeSingle();

  if (product.error) {
    console.error("[review] getReviewPreview products:", product.error.message);
    return fail(LOAD_ERROR);
  }
  if (!product.data) return ok({ kind: "not_found" });
  const row = product.data;
  // status: check kısıtlı kolon, üretilen tipte string (B-16).
  if (!isProductStatus(row.status)) {
    console.error("[review] getReviewPreview: bilinmeyen durum", row.status);
    return fail(LOAD_ERROR);
  }

  const [revision, linkTypes, ownTeam, productPlatformsResult] = await Promise.all([
    // Revizyon yalnızca yayındaki üründe anlamlıdır. Ürün başına en fazla bir açık revizyon var;
    // en son oluşturulan, geri çekilmiş olsa da durumu bildirmek için okunur.
    row.status === "published"
      ? db
          .from("product_revisions")
          .select(REVISION_COLUMNS)
          .eq("product_id", productId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    db.from("link_types").select("code, label, position"),
    // PO 10 Ara: kendi ekibinin ürününde onay ve ret pasif. Sorgu hatası yetki reddi gibi
    // gösterilmez; önizleme yükleme hatasına düşer.
    isProductMember(productId).then(
      (member) => ({ ok: true as const, member }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
    db.from("product_platforms").select("platform_code").eq("product_id", productId),
  ]);

  if (!ownTeam.ok) {
    console.error(
      "[review] getReviewPreview is_product_member:",
      (ownTeam.error as Error)?.message,
    );
    return fail(LOAD_ERROR);
  }
  if (revision.error) {
    console.error("[review] getReviewPreview product_revisions:", revision.error.message);
    return fail(LOAD_ERROR);
  }

  const linkTypeRows = readDictionary("link_types", linkTypes);
  const linkLabels = new Map(linkTypeRows.map((t) => [t.code, t.label]));
  const linkOrder = new Map(linkTypeRows.map((t) => [t.code, t.position ?? 0]));

  if (productPlatformsResult.error) {
    console.error(
      "[review] getReviewPreview product_platforms:",
      productPlatformsResult.error.message,
    );
  }
  const livePlatformCodes = (productPlatformsResult.data ?? []).map((p) => p.platform_code);
  const effectiveLivePlatforms =
    livePlatformCodes.length > 0 ? livePlatformCodes : row.platform ? [row.platform] : [];

  // products ve product_technologies her zaman kaydın kendisini (yayındaki üründe yayındaki
  // sürümü) tutar; bekleyen güncelleme product_revisions.changes içindedir.
  const published: RevisionValues = {
    images: row.product_images.flatMap(({ kind, position, storage_key }): RevisionImage[] =>
      kind === "cover" || kind === "gallery" || kind === "logo"
        ? [{ kind, position, storage_key }]
        : [],
    ),
    name: row.name,
    summary: row.summary,
    description: row.description,
    category: row.category,
    platforms: effectiveLivePlatforms,
    source: row.source,
    sprint_id: row.sprint_id,
    partner_id: row.partner_id,
    support_email: row.support_email,
    video_url: row.video_url,
    technologies: (row.product_technologies ?? []).map((t) => t.technology_code),
    links: normalizeRevisionLinks(
      row.product_links.flatMap((link) =>
        isLinkType(link.link_type)
          ? [{ link_type: link.link_type, title: link.title, url: link.url }]
          : [],
      ),
    ),
  };

  const latestRevision = revision.data;
  let content: ContentWithoutLabels = toContent(published);
  let changed_fields: RevisionField[] = [];
  let checked: RevisionValues = published;

  // Yalnızca bekleyen revizyon uygulanır: onaylanmış revizyon zaten products'ta, geri çekilmiş ya
  // da geri çevrilmiş revizyon vitrine çıkmayacak.
  if (latestRevision?.status === "pending") {
    const preview = buildRevisionPreview(published, latestRevision.changes, row.id);
    if (preview.ignored_keys.length) {
      console.error(
        "[review] getReviewPreview: atlanan revizyon anahtarları",
        preview.ignored_keys,
      );
    }
    content = toContent(preview.edited);
    changed_fields = preview.changed_fields;
    checked = preview.edited;
  }

  // Bağlantılar: onaydan sonra yayına çıkacak liste (bekleyen revizyonda önerilen, T-009). Kontrol
  // sonucu yalnızca kayıttaki bağlantıda var: tür ve adres aynıysa o gösterilir, yeni ya da değişen
  // adres "kontrol edilmedi"dir. Onayda kanıt önerilen bağlantıyla yeniden alınır (decision/queries).
  const liveLinks = new Map(row.product_links.map((link) => [link.link_type, link]));
  const links: PreviewLink[] = checked.links
    .map((link) => {
      const live = liveLinks.get(link.link_type);
      const same = live?.url === link.url;
      return {
        link_type: link.link_type,
        label: linkLabels.get(link.link_type)?.trim() || undefined,
        title: link.title,
        url: link.url,
        check_status: same ? toCheckStatus(live.check_status) : null,
        checked_at: same ? live.checked_at : null,
      };
    })
    .sort(
      (a, b) =>
        (linkOrder.get(a.link_type) ?? Number.MAX_SAFE_INTEGER) -
        (linkOrder.get(b.link_type) ?? Number.MAX_SAFE_INTEGER),
    );

  // Kontrol listesi (shared/product-rules): ürün ekibinin gönderimde gördüğü değerlendirmenin
  // aynısı. Revizyonda onaydan sonra yayına çıkacak değerler denetlenir; slug revizyona girmez.
  // Ekip için kayıttaki değerler kullanılır.
  const checklistLinks: ChecklistLink[] = links.flatMap((link) =>
    isLinkType(link.link_type)
      ? [{ link_type: link.link_type, check_status: link.check_status }]
      : [],
  );
  const team = toTeamSummary(row.product_members ?? []);
  // T-157: birim denetlenen kategoriden; Yeni Medya ve Animasyon'da tanıtım videosu bağlantı yerine
  // geçer. Sözlük okunamazsa Yazılım sayılır (en sıkı kural); karar anında sunucu yeniden denetler.
  const categories = await listUnitCategories();
  const unit = categories.ok
    ? (categories.data.find((c) => c.code === checked.category)?.unit ?? null)
    : null;
  const checklist = toReviewChecklist(
    buildSubmissionChecklist({
      productId: row.id,
      fields: {
        name: checked.name,
        summary: checked.summary,
        description: checked.description,
        category: checked.category,
        platforms: checked.platforms.length > 0 ? checked.platforms.join(",") : null,
        source: checked.source,
        slug: row.slug,
        partner_id: checked.partner_id,
        sprint_id: checked.sprint_id === null ? null : String(checked.sprint_id),
      },
      links: checklistLinks,
      images: checked.images,
      imagesUploading: false,
      team,
      unit,
      video: { url: checked.video_url },
    }),
    {
      galleryCount: checked.images.filter((image) => image.kind === "gallery").length,
      missingRoleCount: team?.missingRoleCount ?? 0,
    },
  );

  // Görseller: yetki fonksiyonun başında denetlendi (requireProgramTeam); imza kullanıcının
  // oturumuyla üretilir, Storage kuralı ayrıca uygulanır. Üretilemeyen URL `null`, çizilmez.
  const liveImageIds = new Map(row.product_images.map(({ storage_key, id }) => [storage_key, id]));
  const imageRows = [...checked.images].sort(byKindThenPosition);

  // Platform, kaynak, sprint ve teknoloji etiketleri ile partner adı (vitrindeki getProductLabels ve
  // listPublicProductTechnologies ile aynı davranış, #81, #102): yayına çıkacak değerlerle okunur;
  // okunamazsa loglanır ve ProductDetail o bölümü çizmez (AC-2.2.1-03). Sprint etiketi form ve
  // kuyrukla aynı biçimde `shared/sprints` (`withSprintLabels`) ile üretilir; yalnız kaynak
  // `sprint_case` ise okunur.
  // Program Ekibi okuması için platforms/partners RLS'i dev'de teyit bekliyor (README · T-019).
  const [imageUrls, platformResult, partnerResult, sourceResult, sprintsResult, technologyResult] =
    await Promise.all([
      signStorageKeys(
        supabase,
        imageRows.map((image) => image.storage_key),
      ),
      checked.platforms.length > 0
        ? db.from("platforms").select("code, label").order("position")
        : Promise.resolve(null),
      checked.partner_id
        ? db.from("partners").select("name").eq("id", checked.partner_id).maybeSingle()
        : Promise.resolve(null),
      checked.source
        ? db.from("sources").select("label").eq("code", checked.source).maybeSingle()
        : Promise.resolve(null),
      checked.source === "sprint_case" && checked.sprint_id !== null
        ? listStartedSprints(supabase)
        : Promise.resolve(null),
      checked.technologies.length > 0
        ? db.from("technologies").select("code, label").order("position")
        : Promise.resolve(null),
    ]);
  if (platformResult?.error) {
    console.error("[review] getReviewPreview platforms:", platformResult.error.message);
  }
  if (partnerResult?.error) {
    console.error("[review] getReviewPreview partners:", partnerResult.error.message);
  }
  if (sourceResult?.error) {
    console.error("[review] getReviewPreview sources:", sourceResult.error.message);
  }
  if (technologyResult?.error) {
    console.error("[review] getReviewPreview technologies:", technologyResult.error.message);
  }
  const selectedPlatforms = new Set(checked.platforms);
  const platform_labels = (platformResult?.data ?? []).flatMap(({ code, label }) => {
    const clean = label.trim();
    return selectedPlatforms.has(code) && clean ? [clean] : [];
  });
  const sprint_name = sprintsResult?.ok
    ? sprintsResult.data.find((sprint) => sprint.id === checked.sprint_id)?.label.trim() || null
    : null;
  // Sözlük sırasıyla; sözlükte olmayan kod ve boş etiket atlanır (vitrindeki gibi, #102).
  const selectedTechnologies = new Set(checked.technologies);
  const technology_labels = (technologyResult?.data ?? []).flatMap(({ code, label }) => {
    const clean = label.trim();
    return selectedTechnologies.has(code) && clean ? [clean] : [];
  });

  return ok({
    kind: "found",
    preview: {
      product: {
        id: row.id,
        slug: row.slug,
        name: row.name,
        status: row.status,
        maturity: toMaturity(row.maturity),
        updated_at: row.updated_at,
      },
      content: {
        ...content,
        platform_labels,
        partner_name: partnerResult?.data?.name ?? null,
        source_label: sourceResult?.data?.label?.trim() || null,
        sprint_name,
        technology_labels,
      },
      changed_fields,
      checklist,
      state: resolvePreviewState(row.status, latestRevision?.status ?? null, ownTeam.member),
      revision: latestRevision
        ? {
            id: latestRevision.id,
            status: latestRevision.status,
            submitted_at: latestRevision.submitted_at,
            updated_at: latestRevision.updated_at,
          }
        : null,
      has_partner: checked.partner_id !== null,
      images: imageRows.map((image) => ({
        id: liveImageIds.get(image.storage_key) ?? image.storage_key,
        kind: image.kind,
        position: image.position,
        url: imageUrls.get(image.storage_key) ?? null,
      })),
      links,
    },
  });
}
