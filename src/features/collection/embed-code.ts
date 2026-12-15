/**
 * Gömme kodu (T-131 · US-8.2.3). İstemci bileşeni de kullanır; sunucuya özel kod içermez.
 */
export const EMBED_THEMES = ["light", "dark"] as const;
export type EmbedTheme = (typeof EMBED_THEMES)[number];

export const EMBED_THEME_LABELS: Record<EmbedTheme, string> = { light: "Açık", dark: "Koyu" };

/** Gömmede gösterilen en fazla ürün. */
export const EMBED_PRODUCT_LIMIT = 6;

const EMBED_HEIGHT = 720;

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Metni HTML içeriğine ve tırnaklı özniteliğe güvenle yazar. */
export function escape_html(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** Bilinmeyen ya da boş değer açık temadır. */
export function read_embed_theme(value: string | null): EmbedTheme {
  return value === "dark" ? "dark" : "light";
}

/**
 * Sitelere yapıştırılan `<iframe>`. `sandbox` betik ve form çalıştırmaz, yalnızca yeni sekme açmaya
 * izin verir; `no-referrer` gömen sayfanın adresini göndermez.
 */
export function embed_code(embed_url: string, title: string, theme: EmbedTheme): string {
  const src = escape_html(`${embed_url}?theme=${theme}`);
  return (
    `<iframe src="${src}" title="${escape_html(title)}" width="100%" height="${EMBED_HEIGHT}" ` +
    `style="border:0" loading="lazy" referrerpolicy="no-referrer" ` +
    `sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>`
  );
}
