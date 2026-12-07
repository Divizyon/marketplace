"use client";

import { useCallback, useMemo, useState } from "react";
import type { FormState, Result } from "@/shared/result";
import type { ProductStatus } from "@/shared/product-status";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { canUploadImages } from "../image-rules";
import type { ProductImageView } from "../image-types";
import type { ProductLink } from "../links-types";
import {
  buildSubmissionChecklist,
  CHECKLIST_FIELDS,
  type ChecklistField,
  type ChecklistItem,
  IMAGES_ANCHOR,
  isSubmittable,
  type SubmitProductState,
} from "../submission-checklist";
import type { ProductFieldErrors, ProductFormOptions } from "../types";
import { DeleteProductDialog } from "./DeleteProductDialog";
import { ProductForm, type ProductFormInitial } from "./ProductForm";
import { ProductImages } from "./ProductImages";
import { SubmissionChecklist } from "./SubmissionChecklist";
import { SubmitProductForm } from "./SubmitProductForm";

/**
 * Düzenleme ekranı: form ve silme düğmesi aynı ürün sürümünü (`updated_at`) paylaşır. "Taslak
 * Kaydet" sonrası silme, sayfa yüklendiğindeki eski sürümle değil güncel sürümle çağrılır
 * (AC-1.1.4-02, AC-1.1.2-07). Saf bileşen: sunucu işlemleri prop olarak gelir.
 *
 * Görseller (T-007 · US-1.2.1) formdan ayrı yüklenir; yükleme sürerken "Taslak Kaydet" kilitlenir
 * (AC-1.2.1-04).
 *
 * Taslakta kontrol listesi ve "İncelemeye Gönder" (T-013, T-014): liste formun o anki değerleri,
 * görsellerin güncel hâli, kayıtlı bağlantı kontrolü ve ekip üye sayısıyla canlı hesaplanır.
 * Listeden seçilen ya da gönderimde reddedilen alan kırmızı çerçeveyle vurgulanır; düzelince
 * vurgu kalkar. Yayından Kaldırıldı üründe yeniden gönderim PO'ya soruldu (US-2.5.2); şimdilik
 * yalnızca taslakta görünür.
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
  links,
  memberCount,
  markedFields,
  deleteAction,
  submitAction,
}: {
  productId: string;
  status: ProductStatus;
  isOwner: boolean;
  options: ProductFormOptions;
  hasLiveEligibleLink: boolean;
  initial: ProductFormInitial;
  /** Görseller okunamazsa form açık kalır, hata görsel bölümünde gösterilir (#49). */
  images: Result<ProductImageView[]>;
  links: Pick<ProductLink, "link_type" | "check_status">[];
  memberCount: number;
  /** Geri çevirmede işaretlenen alanlar (AC-1.5.2-04); geri çevrilmemişse boş. */
  markedFields: readonly string[];
  deleteAction: (productId: string, expectedUpdatedAt: string) => Promise<FormState>;
  submitAction: (prev: SubmitProductState, formData: FormData) => Promise<SubmitProductState>;
}) {
  const [updatedAt, setUpdatedAt] = useState(initial.updatedAt);
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [fields, setFields] = useState<Record<ChecklistField, string | null>>(
    () =>
      Object.fromEntries(CHECKLIST_FIELDS.map((f) => [f, initial.values[f]])) as Record<
        ChecklistField,
        string | null
      >,
  );
  const [currentImages, setCurrentImages] = useState<ProductImageView[] | null>(
    images.ok ? images.data : null,
  );
  // Vurgulanan alanlar: listeden seçilen ya da gönderimde reddedilen. Düzelen alanın vurgusu kalkar.
  const [highlighted, setHighlighted] = useState<ReadonlySet<ChecklistField>>(new Set());

  const showSubmission = status === "draft";
  const items = useMemo(
    () =>
      buildSubmissionChecklist({
        productId,
        fields,
        links,
        images: currentImages,
        imagesUploading: uploading,
        memberCount,
      }),
    [productId, fields, links, currentImages, uploading, memberCount],
  );

  const externalErrors: ProductFieldErrors = {};
  for (const item of items) {
    if (item.target.kind === "field" && item.message && highlighted.has(item.target.field)) {
      externalErrors[item.target.field] = item.message;
    }
  }

  function select(item: ChecklistItem) {
    const target = item.target;
    if (target.kind === "field") {
      setHighlighted((current) => new Set(current).add(target.field));
      const element = document.getElementById(target.field);
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
      element?.focus({ preventScroll: true });
    } else if (target.kind === "section") {
      document.getElementById(target.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const onSubmitResult = useCallback((state: SubmitProductState) => {
    const rejected = Object.keys(state.fieldErrors ?? {}) as ChecklistField[];
    if (rejected.length > 0) setHighlighted((current) => new Set([...current, ...rejected]));
  }, []);

  return (
    <>
      {showSubmission ? <SubmissionChecklist items={items} onSelect={select} /> : null}
      <ProductForm
        options={options}
        newProductId={productId}
        hasLiveEligibleLink={hasLiveEligibleLink}
        initial={initial}
        onSaved={(version) => setUpdatedAt(version.updated_at)}
        saveBlocked={uploading}
        onFieldsChange={setFields}
        onDirtyChange={setDirty}
        externalErrors={externalErrors}
        markedFields={markedFields}
      />
      {canUploadImages(status) ? (
        <div id={IMAGES_ANCHOR}>
          {images.ok ? (
            <ProductImages
              productId={productId}
              initialImages={images.data}
              onUploadingChange={setUploading}
              onImagesChange={setCurrentImages}
            />
          ) : (
            <ErrorMessage message={images.error} />
          )}
        </div>
      ) : null}
      {showSubmission ? (
        <SubmitProductForm
          productId={productId}
          updatedAt={updatedAt}
          submittable={isSubmittable(items)}
          unsavedChanges={dirty}
          uploading={uploading}
          action={submitAction}
          onResult={onSubmitResult}
        />
      ) : null}
      <DeleteProductDialog
        productName={initial.values.name}
        status={status}
        isOwner={isOwner}
        action={() => deleteAction(productId, updatedAt)}
      />
    </>
  );
}
