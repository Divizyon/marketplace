"use server";

import { revalidatePath } from "next/cache";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/shared/result";
import { parse_unpublish_input, UNPUBLISH_REASON_ERROR } from "./schemas";

const NO_ACCESS = "Ürün okunamadı ya da yayından kaldırma yetkiniz yok.";

export async function unpublish_product(
  product_id: string,
  updated_at: string,
  _state: FormState,
  reason: string,
): Promise<FormState> {
  await requireProgramTeam();

  const input = parse_unpublish_input(product_id, updated_at, reason);
  if (!input.ok) return input.state;

  const supabase = await createClient();
  const marketplace = supabase.schema("marketplace");
  const { data, error } = await marketplace.rpc("unpublish_product", {
    p_product_id: input.data.product_id,
    p_updated_at: input.data.updated_at,
    p_reason: input.data.reason,
  });

  if (error) {
    if (error.code === "22023") return { fieldErrors: { reason: UNPUBLISH_REASON_ERROR } };
    if (error.code === "42501") return { error: NO_ACCESS };

    console.error("[review] unpublish_product:", error.message);
    return { error: "Ürün şu an yayından kaldırılamıyor. Lütfen tekrar deneyin." };
  }

  if (data === null) {
    const { data: product, error: read_error } = await marketplace
      .from("products")
      .select("status, updated_at")
      .eq("id", input.data.product_id)
      .eq("is_deleted", false)
      .maybeSingle();

    if (read_error) console.error("[review] unpublish_product ürün okuma:", read_error.message);
    if (read_error || !product) return { error: NO_ACCESS };
    if (product.status !== "published") return { error: "Ürün artık yayında değil." };
    if (product.updated_at !== input.data.updated_at) {
      return { error: "Ürün başka bir oturumda değişti. Sayfayı yenileyip tekrar deneyin." };
    }
    return { error: NO_ACCESS };
  }

  revalidatePath("/review/published");
  revalidatePath("/");
  revalidatePath("/showcase/[slug]", "page");
  revalidatePath(`/products/${input.data.product_id}`);
  return { success: true };
}
