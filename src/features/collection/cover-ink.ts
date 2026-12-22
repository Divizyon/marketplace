/** Bu ortalamanın üstündeki kapak açık sayılır; üstüne koyu yazı gelir (0 siyah, 1 beyaz). */
const LIGHT_COVER = 0.6;

/** RGBA piksellerin ortalama parlaklığı açık mı? Saydam piksel beyaz sayılmaz, ağırlığı düşer. */
export function is_light(pixels: Uint8ClampedArray): boolean {
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    sum += (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) * alpha;
    weight += 255 * alpha;
  }
  return weight > 0 && sum / weight > LIGHT_COVER;
}

/** Kapağın kartta görünen kısmında, yazının geldiği alt yarı açık renkli mi? Piksel okunamazsa hayır (beyaz yazı kalır). */
export function is_light_under_text(image: HTMLImageElement): boolean {
  const { naturalWidth: width, naturalHeight: height } = image;
  // Kart oranı sayfaya göre değişir (rafta 3:4, Koleksiyonlar'da yatay da olur).
  const ratio = image.clientWidth / image.clientHeight;
  if (!width || !height || !(ratio > 0)) return false;
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!context) return false;
  // `object-fit: cover` ile aynı kırpma, 12×16'ya küçültülmüş.
  const h = Math.min(height, width / ratio);
  const w = h * ratio;
  try {
    context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h, 0, 0, 12, 16);
    return is_light(context.getImageData(0, 8, 12, 8).data);
  } catch {
    return false;
  }
}
