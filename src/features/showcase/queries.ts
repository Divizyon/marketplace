import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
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
  "id, slug, name, summary, description, category, maturity, status, updated_at" as const;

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

/** Herkese açık bağlantılar (AC-3.2.1-01). Kontrol sonucu ve zamanı görünümde yer almaz. */
export async function listPublicProductLinks(productId: string): Promise<Result<ShowcaseLink[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_product_links")
    .select("link_type, title, url")
    .eq("product_id", productId)
    .order("link_type");

  if (error) {
    console.error("[showcase] listPublicProductLinks:", error.message);
    return fail("Bağlantılar şu an yüklenemiyor.");
  }

  return ok(
    data.flatMap(({ link_type, title, url }) => {
      if (!link_type || !title?.trim() || !url) return [];
      const parsed = URL.parse(url);
      if (!parsed || parsed.protocol !== "https:" || parsed.username || parsed.password) return [];
      return [{ linkType: link_type, title, url: parsed.href }];
    }),
  );
}
