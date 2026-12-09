import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type {
  ProductDetailImage,
  ProductDetailMember,
} from "@/shared/product-detail/ProductDetail";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { checkHttpsUrl, LINK_TYPES, type LinkType } from "@/shared/product-rules/links";
import { fail, ok, type Result } from "@/shared/result";
import type { Maturity } from "@/shared/product-status";
import { toLookup, type ProductLookup, type PublicProductRow } from "./lookup";
import type { ShowcaseLink, ShowcaseProduct } from "./types";

/**
 * OKUMA KALIBI (her feature'ın queries.ts dosyası böyle yazılır):
 *  1) Sunucu istemcisini al (kullanıcının oturumuyla → RLS çalışır)
 *  2) Yalnızca gereken kolonları seç (`*` değil) — vitrinde sadece herkese açık alanlar
 *  3) Hata varsa logla ve Result döndür; exception fırlatma
 *
 * Vitrin YALNIZCA `marketplace.public_products` görünümünden okur, tablolardan okumaz: eski tablo
 * okuma izinleri kapatılacak (Tech Lead). Görünüm silinmiş ürünü ve Yayında / Arşivlendi dışındaki
 * durumları döndürmez, `is_deleted` kolonu da yoktur. Bu yüzden kodda silinmişlik süzülmez.
 */
const VIEW = "public_products";

// Ziyaretçiye açık alanlar (ADR v8 §2). Gerekçe, Ürün Sahibi, işlem geçmişi görünümde de yoktur.
const CARD_COLUMNS = "id, slug, name, summary, category, maturity" as const;
const DETAIL_COLUMNS =
  "id, slug, name, summary, description, category, platform, partner_id, maturity, status, updated_at, video_url, support_email" as const;

const PAGE_SIZE = 24; // TODO: sayfa boyutu uygulamada belirlenecek (ADR v8 §4.5)

/**
 * Vitrin listesi: yalnızca Yayında ürünler; en yeni yayın üstte (AC-3.3.1-01).
 * Görünümde Arşivlendi ürünler de vardır (doğrudan bağlantı için), bu yüzden `status` süzgeci gereklidir.
 */
export async function listPublishedProducts(): Promise<Result<ShowcaseProduct[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from(VIEW)
    .select(CARD_COLUMNS)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(PAGE_SIZE);

  if (error) {
    console.error("[showcase] listPublishedProducts:", error.message);
    return fail("Ürünler şu an yüklenemiyor.");
  }
  // Görünüm kolonları tipte hep nullable gelir. Kimliği ya da adresi olmayan kart açılamaz, atlanır.
  return ok(
    data.flatMap((p) =>
      p.id && p.slug
        ? [
            {
              id: p.id,
              slug: p.slug,
              name: p.name ?? "",
              summary: p.summary ?? "",
              category: p.category ?? "",
              // Değer kümesini tablodaki check kısıtı garanti eder; tipte string gelir.
              maturity: p.maturity as Maturity | null,
            },
          ]
        : [],
    ),
  );
}

/**
 * Ürün detay: Yayında ve Arşivlendi ürünler açılır, diğer her durum 404'e gider (AC-3.1.1-04).
 * Durum kararı `toLookup`'tadır (lookup.ts). Sayfa ve `generateMetadata` (noindex) aynı isteği
 * paylaşır: `cache` bir istek içinde sorguyu tek sefere indirir.
 */
export const getPublicProductBySlug = cache(
  async (slug: string): Promise<Result<ProductLookup>> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .schema("marketplace")
      .from(VIEW)
      .select(DETAIL_COLUMNS)
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      console.error("[showcase] getPublicProductBySlug:", error.message);
      return fail("Ürün yüklenemedi.");
    }
    if (!data?.id) return ok({ kind: "not_found" });
    return ok(toLookup(data as PublicProductRow)); // maturity: yukarıdaki not
  },
);

/**
 * Detay galerisi: kayıtlı sırayla galeri görselleri, kısa ömürlü imzalı URL ile (AC-3.1.1-02, AC-1.2.1-06).
 * Yalnızca `public_product_images` görünümünden okunur: görünüm yalnızca Yayında ve Arşivlendi,
 * silinmemiş ürünlerin canlı görsellerini döndürür. Durum kontrolü imzalamadan önce böylece yapılmış
 * olur (ADR v8 §4.3); onay bekleyen revizyon görseli görünümde yoktur, vitrinde görünmez (§4.4).
 * İmzası üretilemeyen görsel `url: null` döner ve bileşen onu çizmez.
 */
export async function listPublicGallery(productId: string): Promise<Result<ProductDetailImage[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("storage_key, position")
    .eq("product_id", productId)
    .eq("kind", "gallery")
    .order("position", { ascending: true });

  if (error) {
    console.error("[showcase] listPublicGallery:", error.message);
    return fail("Görseller şu an yüklenemiyor.");
  }

  const keys = data.flatMap(({ storage_key }) => (storage_key ? [storage_key] : []));
  const urls = await signStorageKeys(supabase, keys);
  // Görünümde satır kimliği yok; storage_key üründe benzersizdir ve anahtar olarak kullanılır.
  return ok(keys.map((key) => ({ id: key, url: urls.get(key) ?? null })));
}

/** Paylaşım önizlemesinde dönen kapak görseli. */
export type CoverImage = { body: ArrayBuffer; contentType: string };

// Yükleme yalnızca bu biçimleri kabul eder (product-submission · processImage).
const COVER_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const COVER_FETCH_TIMEOUT_MS = 10_000;

/**
 * Paylaşım önizlemesi için onaylı kapak görselinin kendisi (AC-3.1.1-03). Çağıran ürünün Yayında ya da
 * Arşivlendi olduğunu `getPublicProductBySlug` ile kontrol etmiş olmalıdır.
 * Kapak `public_product_images` görünümünden okunur (revizyon görseli burada yoktur, §4.4). İmzalı
 * Storage adresi sunucuda kalır: görsel sunucuda çekilir ve baytları döner, adres dışarı verilmez.
 * Kapak yoksa ya da imzası üretilemiyorsa `null` döner.
 */
export async function getPublicCoverImage(productId: string): Promise<Result<CoverImage | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_images")
    .select("storage_key")
    .eq("product_id", productId)
    .eq("kind", "cover")
    .order("position", { ascending: true })
    .limit(1);

  if (error) {
    console.error("[showcase] getPublicCoverImage:", error.message);
    return fail("Kapak görseli şu an yüklenemiyor.");
  }

  const key = data[0]?.storage_key;
  if (!key) return ok(null);
  const url = (await signStorageKeys(supabase, [key])).get(key);
  if (!url) return ok(null);

  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(COVER_FETCH_TIMEOUT_MS),
    });
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!response.ok || !COVER_CONTENT_TYPES.has(contentType)) {
      console.error("[showcase] getPublicCoverImage: yanıt", response.status, contentType);
      return fail("Kapak görseli şu an yüklenemiyor.");
    }
    return ok({ body: await response.arrayBuffer(), contentType });
  } catch (cause) {
    console.error(
      "[showcase] getPublicCoverImage:",
      cause instanceof Error ? cause.message : cause,
    );
    return fail("Kapak görseli şu an yüklenemiyor.");
  }
}

/** Detayda gösterilen sözlük etiketleri. Bulunamayan değer `null` döner ve satırı çizilmez. */
export type ProductLabels = { platform: string | null; partner: string | null };

/**
 * Platform etiketi ve partner adı sözlüklerden okunur (ikisi de ziyaretçiye açık). Platform şemada
 * tek değerlidir (`products.platform`); çoklu seçim kararı Tech Lead'de açık.
 * Sözlük okunamazsa detay bozulmaz: hata loglanır, ilgili satır gösterilmez.
 */
export async function getProductLabels(
  platform: string | null,
  partnerId: string | null,
): Promise<ProductLabels> {
  const supabase = await createClient();
  const db = supabase.schema("marketplace");

  const [platformResult, partnerResult] = await Promise.all([
    platform
      ? db.from("platforms").select("label").eq("code", platform).maybeSingle()
      : Promise.resolve(null),
    partnerId
      ? db.from("partners").select("name").eq("id", partnerId).maybeSingle()
      : Promise.resolve(null),
  ]);

  if (platformResult?.error) {
    console.error("[showcase] getProductLabels platform:", platformResult.error.message);
  }
  if (partnerResult?.error) {
    console.error("[showcase] getProductLabels partner:", partnerResult.error.message);
  }

  return {
    platform: platformResult?.data?.label ?? null,
    partner: partnerResult?.data?.name ?? null,
  };
}

const isLinkType = (value: string): value is LinkType =>
  (LINK_TYPES as readonly string[]).includes(value);

/**
 * Herkese açık bağlantılar (AC-3.2.1-01, AC-3.2.1-04). Kontrol sonucu ve zamanı görünümde yer almaz.
 * Yalnızca bilinen türde, başlıklı ve geçerli https adresli bağlantı döner (kural:
 * `@/shared/product-rules/links`); bozuk ya da boş bağlantı hiç gösterilmez. Sıra `LINK_TYPES`'tır.
 * Buton etiketi `link_types` sözlüğündendir; sözlük okunamazsa detay bozulmaz, başlık etiket olur.
 */
export async function listPublicProductLinks(productId: string): Promise<Result<ShowcaseLink[]>> {
  const supabase = await createClient();
  const db = supabase.schema("marketplace");
  const [links, types] = await Promise.all([
    db
      .from("public_product_links")
      .select("link_type, title, url")
      .eq("product_id", productId)
      .order("link_type"),
    db.from("link_types").select("code, label").order("position"),
  ]);

  if (links.error) {
    console.error("[showcase] listPublicProductLinks:", links.error.message);
    return fail("Bağlantılar şu an yüklenemiyor.");
  }
  if (types.error) {
    console.error("[showcase] listPublicProductLinks link_types:", types.error.message);
  }
  const labels = new Map((types.data ?? []).map(({ code, label }) => [code, label.trim()]));

  return ok(
    links.data
      .flatMap(({ link_type, title, url }) => {
        const cleanTitle = title?.trim();
        if (!link_type || !isLinkType(link_type) || !cleanTitle || !url) return [];
        const checked = checkHttpsUrl(url);
        if (!checked.ok) return [];
        const label = labels.get(link_type) || cleanTitle;
        return [{ link_type, label, title: cleanTitle, url: checked.url }];
      })
      .sort((a, b) => LINK_TYPES.indexOf(a.link_type) - LINK_TYPES.indexOf(b.link_type)),
  );
}

/**
 * Ürün ekibi (AC-3.2.1-03): yalnızca `public_product_members` görünümünden, üye başına proje rolü
 * etiketi (Veri #168). Görünüm Yayında ve Arşivlendi, silinmemiş ürünlerin üyelerini döndürür; üye
 * kimliği, Ürün Sahibi işareti, isim ve profil bilgisi taşımaz (ADR v8 §2). Profil görünürlüğü
 * tanımlanana kadar herkes "Ekip üyesi · rol" olarak gösterilir (PO kararı, 8–9 Ara): `name` her
 * zaman `null`. Rolü atanmamış üye yalnızca "Ekip üyesi" olur.
 */
export async function listPublicProductMembers(
  productId: string,
): Promise<Result<ProductDetailMember[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_members")
    .select("role_label")
    .eq("product_id", productId)
    .order("role_label", { nullsFirst: false });

  if (error) {
    console.error("[showcase] listPublicProductMembers:", error.message);
    return fail("Ürün ekibi şu an yüklenemiyor.");
  }

  return ok(
    data.map(({ role_label }) => ({ name: null, project_role_label: role_label?.trim() || null })),
  );
}
