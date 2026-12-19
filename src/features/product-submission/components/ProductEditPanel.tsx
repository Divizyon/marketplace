"use client";

import { useCallback, useMemo, useState } from "react";
import type { FormState, Result } from "@/shared/result";
import type { ProductStatus } from "@/shared/product-status";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { categoryUnit } from "@/shared/units/units";
import { canUploadImages } from "../image-rules";
import { parseVideoUrl } from "../links-schemas";
import { canSubmitFrom } from "../submit-rules";
import type { ProductImageView } from "../image-types";
import {
  buildSubmissionChecklist,
  checklistElementId,
  type ChecklistField,
  type ChecklistLink,
  type ChecklistItem,
  IMAGES_ANCHOR,
  isSubmittable,
  type SubmitProductState,
  type TeamSummary,
  toChecklistFields,
} from "../submission-checklist";
import type { ProductFieldErrors, ProductFormOptions, ProductPeriodView } from "../types";
import { DeleteProductDialog } from "./DeleteProductDialog";
import { ProductForm, type ProductFormInitial } from "./ProductForm";
import { ProductImages } from "./ProductImages";
import { SubmissionChecklist } from "./SubmissionChecklist";
import { SubmitProductForm } from "./SubmitProductForm";
import styles from "./ProductEditPanel.module.css";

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
 * vurgu kalkar. Yayından Kaldırıldı üründe aynı akış "Tekrar İncelemeye Gönder" adıyla çalışır
 * (T-025 · AC-2.5.2-02).
 *
 * shortcut: silme penceresindeki ürün adı sayfa yüklendiğindeki addır; kayıtla ad değişirse yenilenene kadar eski görünür.
 */
export function ProductEditPanel({
  productId,
  draft_owner_id,
  status,
  isOwner,
  options,
  hasLiveEligibleLink,
  videoUrl = null,
  period,
  initial,
  images,
  links,
  team,
  markedFields,
  deleteAction,
  submitAction,
}: {
  productId: string;
  draft_owner_id?: string;
  status: ProductStatus;
  isOwner: boolean;
  options: ProductFormOptions;
  hasLiveEligibleLink: boolean;
  /**
   * Kayıtlı tanıtım videosu (T-157): Yeni Medya ve Animasyon'da bağlantı maddesini karşılar ve
   * "Yayında" olgunluğunu açar. Video bağlantılar sayfasında düzenlenir.
   */
  videoUrl?: string | null;
  /** Salt okunur "Dönem" alanı (T-092). */
  period?: ProductPeriodView;
  initial: ProductFormInitial;
  /** Görseller okunamazsa form açık kalır, hata görsel bölümünde gösterilir (#49). */
  images: Result<ProductImageView[]>;
  /** Bağlantılar ve ekip okunamazsa form açık kalır, gönderim kapalıdır (Tech Lead, 8 Ara). */
  links: Result<ChecklistLink[]>;
  team: Result<TeamSummary>;
  /** Geri çevirmede işaretlenen alanlar (AC-1.5.2-04); geri çevrilmemişse boş. */
  markedFields: readonly string[];
  deleteAction: (productId: string, expectedUpdatedAt: string) => Promise<FormState>;
  submitAction: (prev: SubmitProductState, formData: FormData) => Promise<SubmitProductState>;
}) {
  const [updatedAt, setUpdatedAt] = useState(initial.updatedAt);
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [fields, setFields] = useState<Record<ChecklistField, string | null>>(() =>
    toChecklistFields(initial.values),
  );
  const [currentImages, setCurrentImages] = useState<ProductImageView[] | null>(
    images.ok ? images.data : null,
  );
  // Gönderimde sunucunun yeniden kontrol ettiği bağlantı sonuçları. Sayfa verisi değişene kadar
  // listede bunlar kullanılır: son kontrolde ulaşılamayan bağlantı "Tamam" kalmaz.
  const [checkedLinks, setCheckedLinks] = useState<{
    base: Result<ChecklistLink[]>;
    links: ChecklistLink[];
  } | null>(null);
  const linksForChecklist =
    checkedLinks && checkedLinks.base === links ? checkedLinks.links : links.ok ? links.data : null;
  // Vurgulanan alanlar: listeden seçilen ya da gönderimde reddedilen. Düzelen alanın vurgusu kalkar.
  const [highlighted, setHighlighted] = useState<ReadonlySet<ChecklistField>>(new Set());

  const showSubmission = canSubmitFrom(status);
  // Birim formdaki o anki kategoriden (T-157): kategori değişince liste anında yeni birime göre.
  const unit = categoryUnit(options.categories, fields.category);
  const items = useMemo(
    () =>
      buildSubmissionChecklist({
        productId,
        fields,
        links: linksForChecklist,
        images: currentImages,
        imagesUploading: uploading,
        team: team.ok ? team.data : null,
        unit,
        video: { url: videoUrl },
      }),
    [productId, fields, linksForChecklist, currentImages, uploading, team, unit, videoUrl],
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
      const element = document.getElementById(checklistElementId(target.field));
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
      element?.focus({ preventScroll: true });
    } else if (target.kind === "section") {
      document.getElementById(target.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const onSubmitResult = useCallback(
    (state: SubmitProductState) => {
      if (state.links) setCheckedLinks({ base: links, links: state.links });
      const rejected = Object.keys(state.fieldErrors ?? {}) as ChecklistField[];
      if (rejected.length > 0) setHighlighted((current) => new Set([...current, ...rejected]));
    },
    [links],
  );

  return (
    <>
      {showSubmission ? <SubmissionChecklist items={items} onSelect={select} /> : null}
      <ProductForm
        options={options}
        newProductId={productId}
        draft_owner_id={draft_owner_id}
        hasLiveEligibleLink={hasLiveEligibleLink}
        hasValidVideo={videoUrl !== null && parseVideoUrl(videoUrl) !== null}
        period={period}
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
        <div className={styles.submit}>
          <SubmitProductForm
            productId={productId}
            resubmit={status === "unpublished"}
            updatedAt={updatedAt}
            submittable={isSubmittable(items)}
            unsavedChanges={dirty}
            uploading={uploading}
            action={submitAction}
            onResult={onSubmitResult}
          />
        </div>
      ) : null}
      <div className={styles.delete}>
        <DeleteProductDialog
          productName={initial.values.name}
          status={status}
          isOwner={isOwner}
          action={() => deleteAction(productId, updatedAt)}
        />
      </div>
    </>
  );
}
