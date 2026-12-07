"use client";

import { useState } from "react";
import type { FormState } from "@/shared/result";
import type { ProductStatus } from "@/shared/product-status";
import type { ProductFormOptions } from "../types";
import { DeleteProductDialog } from "./DeleteProductDialog";
import { ProductForm, type ProductFormInitial } from "./ProductForm";

/**
 * Düzenleme ekranı: form ve silme düğmesi aynı ürün sürümünü (`updated_at`) paylaşır. "Taslak
 * Kaydet" sonrası silme, sayfa yüklendiğindeki eski sürümle değil güncel sürümle çağrılır
 * (AC-1.1.4-02, AC-1.1.2-07). Saf bileşen: sunucu işlemi prop olarak gelir.
 *
 * shortcut: silme penceresindeki ürün adı sayfa yüklendiğindeki addır; kayıtla ad değişirse yenilenene kadar eski görünür.
 */
export function ProductEditPanel({
  productId,
  status,
  isOwner,
  options,
  hasLiveEligibleLink,
  initial,
  deleteAction,
}: {
  productId: string;
  status: ProductStatus;
  isOwner: boolean;
  options: ProductFormOptions;
  hasLiveEligibleLink: boolean;
  initial: ProductFormInitial;
  deleteAction: (productId: string, expectedUpdatedAt: string) => Promise<FormState>;
}) {
  const [updatedAt, setUpdatedAt] = useState(initial.updatedAt);
  return (
    <>
      <ProductForm
        options={options}
        newProductId={productId}
        hasLiveEligibleLink={hasLiveEligibleLink}
        initial={initial}
        onSaved={(version) => setUpdatedAt(version.updated_at)}
      />
      <DeleteProductDialog
        productName={initial.values.name}
        status={status}
        isOwner={isOwner}
        action={() => deleteAction(productId, updatedAt)}
      />
    </>
  );
}
