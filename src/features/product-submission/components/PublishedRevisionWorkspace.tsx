"use client";

import { useCallback, useRef, useState } from "react";
import type { ImageActionResult } from "../image-actions";
import type { ProductImageView } from "../image-types";
import type { RevisionImageActionResult } from "../revision-image-actions";
import type { ProductFormOptions, ProductPeriodView } from "../types";
import { uploadImage, type UploadHandle, type UploadRequest } from "../upload-client";
import {
  ProductForm,
  type ProductFormInitial,
  type ProductFormRevision,
  type SavedRevision,
} from "./ProductForm";
import { ProductImages } from "./ProductImages";

type RemoveImage = (
  productId: string,
  revisionUpdatedAt: string | null,
  storageKey: string,
) => Promise<RevisionImageActionResult>;

type ReorderGallery = (
  productId: string,
  revisionUpdatedAt: string | null,
  orderedKeys: string[],
) => Promise<RevisionImageActionResult>;

/**
 * Yayındaki ürün güncellemesinin istemci tarafı (T-006, T-008 · AC-1.2.1-07): görsel önerisi ve
 * ürün formu AYNI taslak revizyona yazar. `save_product_revision` revizyonun sürümüne koşullu
 * olduğu için ikisi son bilinen sürümü paylaşır; biri kaydedince diğeri yeni sürümle devam eder.
 *
 *  - görsel bölümü: yükleme route handler'a (XHR), silme ve sıra action'lara; her başarılı işlem
 *    yeni sürümü döner, form `revision.external` ile öğrenir
 *  - form: kaydedince sürüm `revision.onSaved` ile buraya gelir; sonraki görsel işlemi onu kullanır
 *  - görsel yüklenirken form kaydı kilitli (aynı sürümle iki kayıt yarışmasın)
 *  - incelemede: ikisi de kilitli
 *
 * Saf bileşen: action'lar prop olarak gelir (PublishedProductEditor). Çakışmada sürüm devralınmaz;
 * kullanıcı sayfayı yeniler (başka sekmenin kaydı ezilmesin).
 */
export function PublishedRevisionWorkspace({
  productId,
  options,
  period,
  initial,
  revision,
  images,
  imageActions,
  upload = uploadImage,
}: {
  productId: string;
  options: ProductFormOptions;
  /** Salt okunur "Dönem" alanı (T-092). */
  period?: ProductPeriodView;
  initial: ProductFormInitial;
  revision: Omit<ProductFormRevision, "external" | "onSaved">;
  /** Önerilen liste (taslak varsa onun listesi, yoksa yayındaki), imzalı URL'lerle. */
  images: ProductImageView[];
  imageActions: { remove: RemoveImage; reorder: ReorderGallery };
  /** Testte taklit edilir. */
  upload?: (request: UploadRequest) => UploadHandle;
}) {
  const versionRef = useRef<string | null>(revision.current?.updated_at ?? null);
  const [external, setExternal] = useState<SavedRevision | null>(null);
  const [uploading, setUploading] = useState(false);

  const adopt = useCallback((saved: SavedRevision) => {
    versionRef.current = saved.updated_at;
    setExternal(saved);
  }, []);

  const onFormSaved = useCallback((saved: SavedRevision) => {
    versionRef.current = saved.updated_at;
  }, []);

  const uploadToRevision = useCallback(
    (request: UploadRequest): UploadHandle => {
      const handle = upload({ ...request, revisionUpdatedAt: versionRef.current });
      return {
        abort: handle.abort,
        promise: handle.promise.then((result) => {
          if (result.ok && result.revision) adopt(result.revision);
          return result;
        }),
      };
    },
    [upload, adopt],
  );

  const removeFromRevision = useCallback(
    async (id: string, imageId: string): Promise<ImageActionResult> => {
      const result = await imageActions.remove(id, versionRef.current, imageId);
      if (!result.ok) return { ok: false, error: result.error };
      adopt(result.revision);
      return { ok: true };
    },
    [imageActions, adopt],
  );

  const reorderInRevision = useCallback(
    async (id: string, orderedIds: string[]): Promise<ImageActionResult> => {
      const result = await imageActions.reorder(id, versionRef.current, orderedIds);
      if (!result.ok) return { ok: false, error: result.error };
      adopt(result.revision);
      return { ok: true };
    },
    [imageActions, adopt],
  );

  const locked = revision.locked === true;

  return (
    <>
      <ProductImages
        productId={productId}
        initialImages={images}
        onUploadingChange={setUploading}
        upload={uploadToRevision}
        deleteImage={removeFromRevision}
        saveGalleryOrder={reorderInRevision}
        exclusive
        locked={locked}
      />
      <ProductForm
        mode="revision"
        options={options}
        newProductId={productId}
        period={period}
        initial={initial}
        saveBlocked={uploading}
        revision={{ ...revision, external, onSaved: onFormSaved }}
      />
    </>
  );
}
