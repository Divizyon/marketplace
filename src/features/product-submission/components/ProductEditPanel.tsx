"use client";

import { useState } from "react";
import type { FormState, Result } from "@/shared/result";
import type { ProductStatus } from "@/shared/product-status";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { canUploadImages } from "../image-rules";
import type { ProductImageView } from "../image-types";
import type { ProductFormOptions } from "../types";
import { DeleteProductDialog } from "./DeleteProductDialog";
import { ProductForm, type ProductFormInitial } from "./ProductForm";
import { ProductImages } from "./ProductImages";

/**
 * Düzenleme ekranı: form ve silme düğmesi aynı ürün sürümünü (`updated_at`) paylaşır. "Taslak
 * Kaydet" sonrası silme, sayfa yüklendiğindeki eski sürümle değil güncel sürümle çağrılır
 * (AC-1.1.4-02, AC-1.1.2-07). Saf bileşen: sunucu işlemi prop olarak gelir.
 *
 * Görseller (T-007 · US-1.2.1) formdan ayrı yüklenir; yükleme sürerken "Taslak Kaydet" kilitlenir
 * (AC-1.2.1-04).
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
  images,
  deleteAction,
}: {
  productId: string;
  status: ProductStatus;
  isOwner: boolean;
  options: ProductFormOptions;
  hasLiveEligibleLink: boolean;
  initial: ProductFormInitial;
  images: Result<ProductImageView[]>;
  deleteAction: (productId: string, expectedUpdatedAt: string) => Promise<FormState>;
}) {
  const [updatedAt, setUpdatedAt] = useState(initial.updatedAt);
  const [uploading, setUploading] = useState(false);
  return (
    <>
      <ProductForm
        options={options}
        newProductId={productId}
        hasLiveEligibleLink={hasLiveEligibleLink}
        initial={initial}
        onSaved={(version) => setUpdatedAt(version.updated_at)}
        saveBlocked={uploading}
      />
      {canUploadImages(status) &&
        (images.ok ? (
          <ProductImages
            productId={productId}
            initialImages={images.data}
            onUploadingChange={setUploading}
          />
        ) : (
          <ErrorMessage message={images.error} />
        ))}
      <DeleteProductDialog
        productName={initial.values.name}
        status={status}
        isOwner={isOwner}
        action={() => deleteAction(productId, updatedAt)}
      />
    </>
  );
}
