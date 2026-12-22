import { CoverImage } from "@/shared/product-card/CoverImage";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";

/** Ürün kapağı; kapak yoksa ya da yüklenemezse ürüne özgü tonda baş harf. Ölçü `className`'den gelir. */
export function ProductCover({
  name,
  src,
  className,
}: {
  name: string;
  src?: string | null;
  className: string;
}) {
  const placeholder = (
    <span aria-hidden data-tone={toneOf(name)} className={`${className} ${tone.tone}`}>
      {initialOf(name)}
    </span>
  );
  return src ? <CoverImage src={src} className={className} fallback={placeholder} /> : placeholder;
}
