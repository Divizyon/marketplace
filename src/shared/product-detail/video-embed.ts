import { parseVideoUrl, type VideoReference } from "@/shared/product-rules/links";

/**
 * Tanıtım videosunun oynatıcı adresi (AC-3.2.1-02). Adres kayıtlı URL'den değil, `parseVideoUrl`
 * ile doğrulanmış YouTube ya da Loom kimliğinden üretilir (Tech Lead kararı, 9 Ara): serbest bir
 * iframe adresi hiçbir zaman çizilmez. YouTube için çerezsiz alan adı kullanılır.
 */
export function videoEmbedUrl(ref: VideoReference): string {
  return ref.provider === "youtube"
    ? `https://www.youtube-nocookie.com/embed/${ref.id}`
    : `https://www.loom.com/embed/${ref.id}`;
}

/** Kayıtlı video adresinden oynatıcı adresi; geçersizse `null` (bölüm çizilmez, AC-3.2.1-04). */
export function toVideoEmbedUrl(videoUrl: string | null | undefined): string | null {
  const ref = videoUrl ? parseVideoUrl(videoUrl) : null;
  return ref ? videoEmbedUrl(ref) : null;
}
