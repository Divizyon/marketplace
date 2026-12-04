import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { toLookup, type ProductLookup } from "./lookup";
import type { ShowcaseProduct } from "./types";

/**
 * OKUMA KALIBI (her feature'ın queries.ts dosyası böyle yazılır):
 *  1) Sunucu istemcisini al (kullanıcının oturumuyla → RLS çalışır)
 *  2) Yalnızca gereken kolonları seç (`*` değil) — vitrinde sadece herkese açık alanlar
 *  3) Hata varsa logla ve Result döndür; exception fırlatma
 */

// Ziyaretçiye açık alanlar (ADR v8 §2). Gerekçe, Ürün Sahibi, işlem geçmişi ASLA seçilmez.
const CARD_COLUMNS = "id, slug, name, summary, category, maturity" as const;
const DETAIL_COLUMNS =
  "slug, name, summary, description, category, maturity, status, guncellenme_zamani, silindi_mi" as const;

const PAGE_SIZE = 24; // TODO: sayfa boyutu uygulamada belirlenecek (ADR v8 §4.5)

/** Vitrin listesi: yalnızca Yayında, silinmemiş ürünler; en yeni yayın üstte (AC-3.3.1-01). */
export async function listPublishedProducts(): Promise<Result<ShowcaseProduct[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(CARD_COLUMNS)
    .eq("status", "yayinda")
    .eq("silindi_mi", false)
    .order("published_at", { ascending: false })
    .limit(PAGE_SIZE);

  if (error) {
    console.error("[showcase] listPublishedProducts:", error.message);
    return fail("Ürünler şu an yüklenemiyor.");
  }
  // Yayındaki üründe bu alanlar gönderimde zorunludur (şema v1'de taslak için nullable).
  return ok(
    data.map((p) => ({
      ...p,
      slug: p.slug ?? "",
      name: p.name ?? "",
      summary: p.summary ?? "",
      category: p.category ?? "",
    })),
  );
}

/**
 * Ürün detay: Yayında ve Arşivlendi ürünler açılır; silinmiş ürün "Ürün bulunamadı" ekranına,
 * diğer durumlar 404'e gider (AC-3.1.1-04, AC-1.1.4-04). Karar `toLookup`'tadır (lookup.ts).
 * Kayıt her durumda okunur; yalnızca durum ve silinme bilgisi için, içerik dönmez.
 */
export async function getPublicProductBySlug(slug: string): Promise<Result<ProductLookup>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(DETAIL_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    console.error("[showcase] getPublicProductBySlug:", error.message);
    return fail("Ürün yüklenemedi.");
  }
  return ok(toLookup(data));
}
