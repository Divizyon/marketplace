import "server-only";
import { headers } from "next/headers";
import { SELECTION_PAGE_PATH, SHORT_CODE_PATTERN, SHORT_LINK_PATH } from "./paths";
import { synthetic } from "./synthetic";
import type { AccessChannel, ShortCodeTarget } from "./types";

/**
 * Kısa bağlantı adaptörü (T-076). Kod üretimi ve eşleme Elif'in T-068'inde / divizyon-veri'de;
 * burada aynı imzayla sentetik veriden okunur. Gerçeği gelince yalnızca bu dosya değişir.
 * Biçim: `<site>/s/<8 karakterlik kod>`; yol 11 karakter (25 sınırının altında).
 */

export type ShortLink = { code: string; url: string };

/** Bağlantının açıldığı site adresi. QA'nın preview'da okuttuğu QR preview'a gider. */
async function site_origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "marketplace.divizyon.dev";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function get_short_link_for_selection(
  selection_id: string,
): Promise<ShortLink | null> {
  const code = synthetic.selection_by_id(selection_id)?.short_code;
  return code ? { code, url: `${await site_origin()}${SHORT_LINK_PATH(code)}` } : null;
}

export async function get_short_link_for_product(
  selection_id: string,
  product_id: string,
): Promise<ShortLink | null> {
  const code = synthetic
    .products(selection_id)
    .find((p) => p.product_id === product_id)?.short_code;
  return code ? { code, url: `${await site_origin()}${SHORT_LINK_PATH(code)}` } : null;
}

export async function resolve_short_code(code: string): Promise<ShortCodeTarget | null> {
  return synthetic.resolve_code(code);
}

/** Etkinlik günü karşılaştırması için Europe/Istanbul takvim günü (YYYY-MM-DD). */
export function istanbul_day(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(at);
}

/** `?via=` → kanal. QR `via=qr`, seçki sayfasındaki buton `via=list` taşır; elle yazılan bağlantı hiçbirini. */
export function access_channel(via: string | null): AccessChannel {
  return via === "qr" ? "qr" : via === "list" ? "selection_page" : "short_link";
}

/**
 * `/s/<kod>` açılınca gidilecek adres (AC-4.3.1-02). Sayım yalnızca burada yapılır ve anonimdir:
 * kısa kod, kanal ve gün; IP, çerez ya da kimlik yok (AC-4.3.3-03).
 * - Seçki kodu → `/selections/<id>`; açılış seçki ziyareti sayılır.
 * - Ürün kodu → `/showcase/<slug>?selection=<seçki id>`.
 * - Seçki Yayında değilse (`available` false) iki kod da seçki sayfasına gider ("erişime kapalı"),
 *   sayılmaz.
 * - Bilinmeyen kod → `/selections/<kod>`: kimlik biçiminde olmadığı için "Seçki bulunamadı" açılır.
 * Küçük harfle yazılan kod da kabul edilir.
 */
export async function follow_short_link(
  raw_code: string,
  via: string | null,
  at = new Date(),
): Promise<string> {
  const code = raw_code.toUpperCase();
  const target = SHORT_CODE_PATTERN.test(code) ? await resolve_short_code(code) : null;
  if (!target) return SELECTION_PAGE_PATH(encodeURIComponent(raw_code));

  const page = SELECTION_PAGE_PATH(target.selection_id);
  if (!target.available) return page;

  synthetic.record_access(code, access_channel(via), istanbul_day(at));
  if (target.kind === "selection" || !target.product_slug) return page;
  return `/showcase/${encodeURIComponent(target.product_slug)}?selection=${target.selection_id}`;
}
