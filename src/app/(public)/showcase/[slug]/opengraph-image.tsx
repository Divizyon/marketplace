import { coverImageResponse } from "@/features/showcase/cover-image-response";

/** Paylaşım önizlemesi kapağı (AC-3.1.1-03). Kural ve önbellek: features/showcase/cover-image-response.ts */
export const alt = "Ürün kapak görseli";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return coverImageResponse(slug);
}
