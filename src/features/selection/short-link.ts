import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  SELECTION_PAGE_PATH,
  SELECTION_UNAVAILABLE_PATH,
  SHORT_CODE_PATTERN,
  SHORT_LINK_PATH,
  UUID_PATTERN,
} from "./paths";
import { nullable_arg, site_origin, type Db } from "./stage-data";
import type { AccessChannel } from "./types";

/**
 * Kısa bağlantı ve erişim sayacı (T-076, T-078; divizyon-veri #221). Ziyaretçi oturumsuzdur:
 * `resolve_selection_short_code`, `record_selection_access` ve `public_products` anon'a açıktır.
 * Sayım anonimdir: kanal ve gün; IP, çerez ya da kimlik tutulmaz, loglanmaz (AC-4.3.3-03).
 */

export type ShortLink = { code: string; url: string };

/**
 * Seçkinin kısa bağlantısı (AC-4.1.5-02, -03). Kod yalnızca Yayında seçkide `public_selections`'ta
 * görünür; Taslak, Kapalı, Arşiv ya da bilinmeyen seçkide `null` döner. Okunamazsa loglanır, `null`.
 */
export async function get_short_link_for_selection(
  selection_id: string,
): Promise<ShortLink | null> {
  if (!UUID_PATTERN.test(selection_id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_selections")
    .select("short_code")
    .eq("id", selection_id)
    .maybeSingle();
  if (error) {
    console.error("[selection] public_selections:", error.code, error.message);
    return null;
  }
  const code = data?.short_code;
  return code ? { code, url: `${await site_origin()}${SHORT_LINK_PATH(code)}` } : null;
}

/**
 * `resolve_selection_short_code` dönüşü. `available` false ise `product_slug` null'dır;
 * `selection_id` yalnızca seçki Yayında ama ürün vitrinden kalkmışsa doludur (T-097).
 */
export type ShortCodeResolution = {
  kind: "selection" | "product";
  available: boolean;
  selection_id: string | null;
  product_slug: string | null;
};

export async function resolve_short_code(
  db: Db,
  code: string,
): Promise<ShortCodeResolution | null> {
  const { data, error } = await db
    .schema("marketplace")
    .rpc("resolve_selection_short_code", { p_code: code })
    .maybeSingle();
  if (error) throw new Error(`Kısa kod çözülemedi: ${error.message}`);
  if (!data) return null;
  return {
    kind: data.kind === "product" ? "product" : "selection",
    available: data.available,
    selection_id: data.selection_id,
    product_slug: data.product_slug,
  };
}

/** Sayım yönlendirmeyi bekletmez ama engellemez de: hata yalnızca kaydedilir. */
async function record_access(
  db: Db,
  selection_id: string,
  product_id: string | null,
  channel: AccessChannel,
): Promise<void> {
  const { error } = await db.schema("marketplace").rpc("record_selection_access", {
    p_selection_id: selection_id,
    p_product_id: nullable_arg(product_id),
    p_channel: channel,
  });
  if (error) console.error("[selection] erişim sayılamadı", error.code, error.message);
}

async function public_product(db: Db, column: "id" | "slug", value: string) {
  const { data } = await db
    .schema("marketplace")
    .from("public_products")
    .select("id, slug")
    .eq(column, value)
    .maybeSingle();
  return data?.id && data.slug ? { id: data.id, slug: data.slug } : null;
}

const showcase_path = (slug: string, selection_id: string) =>
  `/showcase/${encodeURIComponent(slug)}?selection=${selection_id}`;

/** QR `?via=qr` taşır; elle yazılan bağlantı işaretsizdir. */
export function access_channel(via: string | null): AccessChannel {
  return via === "qr" ? "qr" : "short_link";
}

/**
 * `/s/<kod>` açılınca gidilecek adres (AC-4.3.1-02). Sayım yalnızca açık kodda yapılır.
 * - Seçki kodu → `/selections/<id>`; seçki ziyareti sayılır (ürünsüz).
 * - Ürün kodu → `/showcase/<slug>?selection=<id>`; ürün id'si vitrinden slug ile bulunur.
 * - Yayındaki seçkide vitrinden kalkmış ürün → "Sayfa bulunamadı", seçkiye dönüşle (AC-4.3.1-04).
 * - Kapalı seçki → erişime kapalı ekranı (ürün kodunda seçkiye dönüşsüz "Sayfa bulunamadı");
 *   çözümleyici bu kodlarda seçki kimliği döndürmez.
 * - Bilinmeyen ya da biçimsiz kod → `/selections/<kod>`: kimlik biçiminde olmadığı için "Seçki bulunamadı".
 * Küçük harf ve baştaki/sondaki boşluk önemsizdir.
 */
export async function follow_short_link(raw_code: string, via: string | null): Promise<string> {
  const code = raw_code.trim().toUpperCase();
  const not_found = SELECTION_PAGE_PATH(encodeURIComponent(raw_code));
  if (!SHORT_CODE_PATTERN.test(code)) return not_found;

  const db = await createClient();
  const target = await resolve_short_code(db, code);
  if (!target) return not_found;
  if (target.kind === "product" && !target.available) {
    // Seçki Yayındaysa çözümleyici kimliğini yine döndürür (T-097, divizyon-veri #256).
    const back = target.selection_id ? `&selection=${target.selection_id}` : "";
    return `${SELECTION_UNAVAILABLE_PATH}?kind=product${back}`;
  }
  if (!target.available || !target.selection_id) return SELECTION_UNAVAILABLE_PATH;

  const channel = access_channel(via);
  if (target.kind === "selection" || !target.product_slug) {
    await record_access(db, target.selection_id, null, channel);
    return SELECTION_PAGE_PATH(target.selection_id);
  }
  const product = await public_product(db, "slug", target.product_slug);
  if (product) await record_access(db, target.selection_id, product.id, channel);
  return showcase_path(target.product_slug, target.selection_id);
}

/**
 * Seçki sayfasındaki "Ürün sayfasına git" (`/selections/<id>/go/<ürün>`): seçki sayfası kanalını
 * sayar ve vitrine yönlendirir. Biçimsiz kimlik sayılmaz. Ürün vitrinde değilse seçki sayfasına
 * döner. Seçki ya da ürün uygun değilse RPC hata vermeden sayımı reddeder.
 */
export async function follow_selection_product(
  selection_id: string,
  product_id: string,
): Promise<string> {
  if (!UUID_PATTERN.test(selection_id) || !UUID_PATTERN.test(product_id)) {
    return SELECTION_PAGE_PATH(encodeURIComponent(selection_id));
  }
  const db = await createClient();
  const product = await public_product(db, "id", product_id);
  if (!product) return SELECTION_PAGE_PATH(selection_id);
  await record_access(db, selection_id, product.id, "selection_page");
  return showcase_path(product.slug, selection_id);
}
