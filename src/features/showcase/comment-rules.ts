/**
 * Ürün yorumu kuralları (T-154). Veritabanıyla aynıdır (divizyon-veri `product_comments`):
 * metin baştan ve sondan boşluk/satır sonu kırpılır, 2–1000 karakter. Sınır karakter (kod noktası)
 * sayısıdır, Postgres `char_length` gibi; emoji tek karakter sayılır.
 */
export const COMMENT_MIN = 2;
export const COMMENT_MAX = 1000;

/** Profili gizli ya da hesabı etkin olmayan yazarın adı yerine yazılan metin. */
export const ANONYMOUS_AUTHOR = "Divizyon katılımcısı";

export function commentLength(value: string): number {
  return [...value].length;
}

export type ParsedComment = { ok: true; body: string } | { ok: false; error: string };

export function parseCommentBody(raw: unknown): ParsedComment {
  if (typeof raw !== "string") return { ok: false, error: "Yorum metni gerekli." };
  const body = raw.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
  const length = commentLength(body);
  if (length < COMMENT_MIN) {
    return { ok: false, error: `Yorum en az ${COMMENT_MIN} karakter olmalı.` };
  }
  if (length > COMMENT_MAX) {
    return { ok: false, error: `Yorum en fazla ${COMMENT_MAX} karakter olabilir.` };
  }
  return { ok: true, body };
}

/** Görünen yazar adı: ad ve soyad; ikisi de yoksa "Divizyon katılımcısı". E-posta hiç kullanılmaz. */
export function commentAuthorName(name: string | null, surname: string | null): string {
  const full = [name, surname]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return full || ANONYMOUS_AUTHOR;
}
