import "server-only";
import { unstable_rethrow } from "next/navigation";
import { requireProductMember } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { signStorageKeys } from "@/shared/product-images/signed-urls";
import { isRevisionStorageKey } from "@/shared/revision/revision-image-schema";
import { getOpenRevision, getPublishedRevisionValues } from "./revision-queries";
import { currentRevisionImages } from "./revision-images";
import { isUuid } from "./team-schemas";

export async function refreshProductImagePreview(productId: string, imageId: string | null) {
  if (!imageId || !isUuid(productId)) return null;
  const revision = isRevisionStorageKey(imageId, productId);
  if (!revision && !isUuid(imageId)) return null;
  if (!(await getSessionUser())) return null;
  try {
    await requireProductMember(productId);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }

  const supabase = await createClient();
  let key: string;
  if (revision) {
    const [published, open] = await Promise.all([
      getPublishedRevisionValues(productId),
      getOpenRevision(productId),
    ]);
    if (!published.ok || published.data.kind !== "found" || !open.ok) return null;
    const product = published.data.product;
    if (product.status !== "published") return null;
    const images = currentRevisionImages(product.values.images, open.data?.changes);
    if (!images.some((image) => image.storage_key === imageId)) return null;
    key = imageId;
  } else {
    const { data } = await supabase
      .schema("marketplace")
      .from("product_images")
      .select("storage_key")
      .eq("product_id", productId)
      .eq("id", imageId)
      .maybeSingle();
    if (!data) return null;
    key = data.storage_key;
  }

  const urls = await signStorageKeys(supabase, [key]);
  return urls.get(key) ?? null;
}
