import "server-only";
import { headers } from "next/headers";
import { qr_svg } from "@/shared/qr/qr";
import { COLLECTION_EMBED_PATH, PUBLIC_COLLECTION_PATH } from "./paths";

/**
 * Koleksiyon paylaşımının sunucu tarafı (T-131 · US-8.2.3). Koleksiyonda kısa kod yoktur; bağlantı
 * ve QR doğrudan koleksiyon sayfasını açar.
 *
 * Site kökü features/selection/stage-data.ts'teki `site_origin` ile aynıdır: feature'lar arası
 * import yasak, shared'a taşımak ayrı iş (AGENTS.md · Klasör yapısı).
 */
async function site_origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "marketplace.divizyon.dev";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function page_url(slug: string): Promise<string> {
  return `${await site_origin()}${PUBLIC_COLLECTION_PATH(slug)}`;
}

/** QR'dan gelen ziyaret `?via=qr` ile ayrılır; sayımı T-132 yapar. */
export function qr_target(url: string): string {
  return `${url}?via=qr`;
}

export type CollectionShareData = {
  page_url: string;
  qr_svg: string;
  /** Gömme izni kapalıysa `null`; panelde "Göm" bölümü çizilmez. */
  embed_url: string | null;
};

export async function get_collection_share(
  slug: string,
  allow_embed: boolean,
): Promise<CollectionShareData> {
  const url = await page_url(slug);
  return {
    page_url: url,
    qr_svg: qr_svg(qr_target(url)),
    embed_url: allow_embed ? `${await site_origin()}${COLLECTION_EMBED_PATH(slug)}` : null,
  };
}
