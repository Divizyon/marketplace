import { parseVideoUrl, type VideoReference } from "@/shared/product-rules/links";

/**
 * Tanıtım videosunun oynatıcı adresi (AC-3.2.1-02). Adres kayıtlı URL'den değil, `parseVideoUrl`
 * ile doğrulanmış YouTube, Loom ya da Vimeo kimliğinden üretilir (Tech Lead kararı, 9 Ara; Vimeo
 * T-157): serbest bir iframe adresi hiçbir zaman çizilmez. YouTube için çerezsiz alan adı, Vimeo
 * için izleme kapalı (`dnt=1`) oynatıcı kullanılır.
 */
export function videoEmbedUrl(ref: VideoReference): string {
  switch (ref.provider) {
    case "youtube":
      return `https://www.youtube-nocookie.com/embed/${ref.id}`;
    case "loom":
      return `https://www.loom.com/embed/${ref.id}`;
    case "vimeo":
      return `https://player.vimeo.com/video/${ref.id}?dnt=1`;
  }
}

/** Kayıtlı video adresinden oynatıcı adresi; geçersizse `null` (bölüm çizilmez, AC-3.2.1-04). */
export function toVideoEmbedUrl(videoUrl: string | null | undefined): string | null {
  const ref = videoUrl ? parseVideoUrl(videoUrl) : null;
  return ref ? videoEmbedUrl(ref) : null;
}
