import { refreshProductImagePreview } from "@/features/product-submission/image-preview";
import { uploadProductImage } from "@/features/product-submission/image-upload";

/**
 * Görsel yükleme (US-1.2.1 · docs/kararlar.md · B-14). İnce route handler: istek başına tek dosya,
 * tarayıcıdan XMLHttpRequest + FormData (ilerleme çubuğu). Yetki, doğrulama, işleme ve kayıt
 * `features/product-submission/image-upload.ts`'te.
 */
export async function POST(request: Request, ctx: RouteContext<"/products/[id]/images">) {
  const { id } = await ctx.params;
  const { status, body } = await uploadProductImage(id, request);
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request, ctx: RouteContext<"/products/[id]/images">) {
  const { id } = await ctx.params;
  const imageId = new URL(request.url).searchParams.get("imageId");
  const url = await refreshProductImagePreview(id, imageId);
  return Response.json({ url }, { headers: { "Cache-Control": "no-store" } });
}
