import "server-only";
import { escape_html, type EmbedTheme } from "./embed-code";
import { COLLECTION_EMBED_GO_PATH, PUBLIC_COLLECTION_PATH } from "./paths";
import type { SharedCollection, SharedProduct } from "./shared-collection";

/**
 * Gömme sayfasının HTML'i (T-131 · US-8.2.3). Kök layout'un menüsü, altbilgisi ve tema betiği
 * gömmede istenmediği için React sayfası değil, tek başına duran betiksiz bir belgedir.
 * Veritabanından gelen her metin `escape_html`'den geçer.
 *
 * Renk, köşe ve yazı değerleri DESIGN.md §3–6 ile aynıdır; belge globals.css'i yüklemediği için
 * burada tekrar yazılır. Manrope yüklenmez: gömen sitede ek istek açılmaz, sistem yazısı kullanılır.
 */
const THEME_TOKENS: Record<EmbedTheme, string> = {
  light:
    "color-scheme:light;--bg:#f7f8f9;--card:#ffffff;--fill:#eef0f2;--border:#d5d8dc;--text:#111317;--muted:#4a4e55",
  dark: "color-scheme:dark;--bg:#000000;--card:#151515;--fill:#202020;--border:#3a3a3a;--text:#ffffff;--muted:#b8b8b8",
};

const STYLES = `
*{box-sizing:border-box}
body{margin:0;padding:16px;background:var(--bg);color:var(--text);font:400 15px/1.55 system-ui,sans-serif}
a{color:inherit;text-decoration:none}
a:hover{text-decoration:underline}
a:focus-visible{outline:3px solid #e1a041;outline-offset:2px}
h1{margin:0 0 16px;font-size:25px;font-weight:800;line-height:1.1;text-wrap:balance}
p{margin:0}
ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;margin:0;padding:0;list-style:none}
.card{display:block;height:100%;overflow:hidden;background:var(--card);border:1px solid var(--border);border-radius:18px}
.media{display:flex;align-items:center;justify-content:center;width:100%;height:140px;object-fit:cover;background:var(--fill);color:#e1a041;font-size:48px;font-weight:800}
.body{display:block;padding:16px}
.name{display:block;font-size:18px;font-weight:800;line-height:1.25;overflow-wrap:anywhere}
.summary{display:-webkit-box;margin-top:8px;overflow:hidden;color:var(--muted);font-size:13px;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.badge{display:inline-block;margin-bottom:8px;padding:2px 8px;background:var(--fill);border:1px solid var(--border);border-radius:9999px;font-size:12px;font-weight:600}
.more{margin-top:16px;font-weight:600}
.more a{text-decoration:underline}
.notice{padding:16px;background:var(--fill);border:1px solid var(--border);border-radius:18px}
.hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
`;

const NEW_TAB = 'target="_blank" rel="noopener"';
const NEW_TAB_LABEL = '<span class="hidden"> (yeni sekmede açılır)</span>';

export const EMBED_CLOSED_TITLE = "Bu koleksiyon şu an gösterilmiyor.";
export const EMBED_FAILED_TITLE = "Koleksiyon şu an yüklenemedi.";

function document_html(title: string, theme: EmbedTheme, body: string): string {
  return (
    `<!doctype html><html lang="tr"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${escape_html(title)}</title>` +
    `<style>:root{${THEME_TOKENS[theme]}}${STYLES}</style></head><body>${body}</body></html>`
  );
}

function card_html(slug: string, product: SharedProduct): string {
  const initial = [...product.name][0]?.toLocaleUpperCase("tr") ?? "";
  const media = product.cover
    ? `<img class="media" src="${escape_html(product.cover)}" alt="">`
    : `<span class="media" aria-hidden="true">${escape_html(initial)}</span>`;
  const badge = product.badge ? `<span class="badge">${escape_html(product.badge)}</span>` : "";
  const summary = product.summary
    ? `<span class="summary">${escape_html(product.summary)}</span>`
    : "";
  const href = escape_html(COLLECTION_EMBED_GO_PATH(slug, product.id));
  return (
    `<li><a class="card" href="${href}" ${NEW_TAB}>${media}<span class="body">${badge}` +
    `<span class="name">${escape_html(product.name)}${NEW_TAB_LABEL}</span>${summary}</span></a></li>`
  );
}

export function embed_page(
  collection: Pick<SharedCollection, "slug" | "title">,
  contents: { total: number; products: readonly SharedProduct[] },
  theme: EmbedTheme,
): string {
  const href = escape_html(PUBLIC_COLLECTION_PATH(collection.slug));
  const list =
    contents.products.length > 0
      ? `<ul>${contents.products.map((product) => card_html(collection.slug, product)).join("")}</ul>`
      : `<p class="notice">Bu koleksiyonda şu an ürün yok.</p>`;
  return document_html(
    collection.title,
    theme,
    `<main><h1>${escape_html(collection.title)}</h1>${list}` +
      `<p class="more"><a href="${href}" ${NEW_TAB}>Koleksiyonu Divizyon Marketplace'te gör ` +
      `(${contents.total} ürün)${NEW_TAB_LABEL}</a></p></main>`,
  );
}

/** Kapalı koleksiyon ve okuma hatası. Koleksiyonun adı ve varlığı belirtilmez. */
export function embed_notice(title: string, theme: EmbedTheme): string {
  return document_html(
    title,
    theme,
    `<main><div class="notice"><p>${escape_html(title)}</p>` +
      `<p class="more"><a href="/" ${NEW_TAB}>Divizyon Marketplace'e git${NEW_TAB_LABEL}</a></p>` +
      `</div></main>`,
  );
}
