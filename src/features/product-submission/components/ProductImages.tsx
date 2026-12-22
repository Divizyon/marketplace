"use client";

import { ImagePlus } from "lucide-react";
import { ImageCropSelector } from "@/shared/images/ImageCropSelector";
import { useCallback, useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import { Button } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import layout from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
import { deleteProductImage, reorderGallery, type ImageActionResult } from "../image-actions";
import {
  ACCEPTED_IMAGE_TYPES,
  checkCoverCrop,
  checkFileBeforeUpload,
  checkImagesComplete,
  checkLogoCrop,
  COVER_MIN_SIZE,
  formatMegabytes,
  GALLERY_LIMITS,
  IMAGE_MESSAGES,
  isLargeEnoughForCover,
  isLargeEnoughForLogo,
  LOGO_CROP_RULE,
  LOGO_MIN_SIZE,
  MAX_IMAGE_BYTES,
  moveItem,
} from "../image-rules";
import type { CropArea, ImageKind, ImageSize, ProductImageView } from "../image-types";
import {
  read_pending_uploads,
  remove_pending_upload,
  write_pending_upload,
  type PendingUpload,
} from "../pending_uploads";
import {
  imageUploadUrl,
  uploadImage,
  type UploadHandle,
  type UploadRequest,
} from "../upload-client";
import { CoverCropSelector } from "./CoverCropSelector";
import { ImageUploadField, type UploadItemState } from "./ImageUploadField";
import styles from "./ProductImages.module.css";

type UploadItem = {
  key: string;
  /** Yerel "bekleyen yükleme" kaydının kimliği (pending_uploads.ts). */
  pending_id: string;
  kind: ImageKind;
  file: File;
  crop: CropArea | null;
  state: UploadItemState;
};

type CoverDraft = { file: File; url: string; area: CropArea | null; image: ImageSize | null };

const ACCEPT = ACCEPTED_IMAGE_TYPES.join(",");
const KIND_LABEL: Record<ImageKind, string> = { cover: "Kapak", gallery: "Galeri", logo: "Logo" };

/**
 * Kapak ve galeri görseli yükleme (US-1.2.1 · AC-1.2.1-01…04). Taslak ve Yayından Kaldırıldı ürünün
 * düzenleme ekranında görseller doğrudan kaydedilir. Yayındaki üründe (T-008 · AC-1.2.1-07) aynı
 * bileşen revizyon önerisini düzenler: yükleme, silme ve sıra işlevleri çağırandan gelir
 * (PublishedRevisionWorkspace), kimlik olarak `storage_key` kullanılır. Sunucu durumu ayrıca denetler.
 *
 * Dosyalar sırayla, birer birer yüklenir (istek başına tek dosya · B-14); her biri için ilerleme
 * çubuğu, hata ve "Tekrar yükle" gösterilir. Kuyrukta bekleyen ya da yüklenen dosya varken
 * `onUploadingChange(true)` bildirilir: düzenleme ekranı bu sürede kaydetmeyi kilitler.
 * Tür ve boyut tarayıcıda da kontrol edilir (yalnızca kullanıcı deneyimi; asıl denetim sunucuda).
 *
 * Yönetim (T-008 · AC-1.2.1-05): her görsel tek tıkla silinir; kapak silinip yenisi yüklenerek
 * değiştirilir. Galeri sırası "Öne al / Geri al" ile değişir ve hemen kaydedilir. Sıra ile yükleme
 * aynı anda çalışmaz: yükleme sürerken sıra değiştirilemez (yeni görselin sırası sunucuda atanır),
 * sıra kaydedilirken seçilen dosyalar kuyrukta bekler. Sonuç güncel listeye uygulanır. Kapak yoksa ya da galeri 2'nin
 * altındaysa eksikler uyarı olarak gösterilir; gönderimi sunucu aynı kuralla engeller (T-014).
 *
 * `exclusive` (revizyon): her işlem revizyonun sürümünü değiştirdiği için işlemler sırayla yapılır;
 * yükleme sürerken silinmez, silme ya da sıra kaydı sürerken kuyruk bekler.
 * `locked` (revizyon incelemede): görseller yalnızca gösterilir, düğme ve dosya seçici yoktur.
 */
export function ProductImages({
  productId,
  initialImages,
  onUploadingChange,
  onImagesChange,
  upload = uploadImage,
  deleteImage = deleteProductImage,
  saveGalleryOrder = reorderGallery,
  exclusive = false,
  locked = false,
}: {
  productId: string;
  initialImages: ProductImageView[];
  /** İşlemler sırayla: yükleme sürerken silme yok, yönetim sürerken kuyruk bekler (revizyon). */
  exclusive?: boolean;
  /** Yalnızca gösterim (revizyon incelemede). */
  locked?: boolean;
  onUploadingChange: (uploading: boolean) => void;
  /** Kayıtlı görsel listesi değişince (yükleme, silme, sıra) bildirilir: canlı kontrol listesi (T-013). */
  onImagesChange?: (images: ProductImageView[]) => void;
  /** Testte taklit edilir. */
  upload?: (request: UploadRequest) => UploadHandle;
  /** Testte taklit edilir. */
  deleteImage?: (productId: string, imageId: string) => Promise<ImageActionResult>;
  /** Testte taklit edilir. */
  saveGalleryOrder?: (productId: string, orderedIds: string[]) => Promise<ImageActionResult>;
}) {
  const [images, setImages] = useState(initialImages);
  useEffect(() => {
    onImagesChange?.(images);
  }, [images, onImagesChange]);
  const [items, setItemsState] = useState<UploadItem[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [coverDraft, setCoverDraft] = useState<CoverDraft | null>(null);
  const [logoDraft, setLogoDraft] = useState<CoverDraft | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [managing, startManaging] = useTransition();
  // Önceki oturumda yarıda kalmış yüklemeler (AC-1.6.1-06); localStorage açılıştan sonra okunur.
  const [interrupted, setInterrupted] = useState<PendingUpload[]>([]);
  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) setInterrupted(read_pending_uploads(productId));
    });
    return () => {
      mounted = false;
    };
  }, [productId]);

  function dismiss_interrupted(match: (entry: PendingUpload) => boolean) {
    setInterrupted((current) =>
      current.filter((entry) => {
        if (!match(entry)) return true;
        remove_pending_upload(productId, entry.id);
        return false;
      }),
    );
  }

  // Kuyruk eşzamansız döngüde ilerler; güncel liste ref'te de tutulur.
  const itemsRef = useRef<UploadItem[]>([]);
  const busyRef = useRef(false);
  const runningRef = useRef(false);
  const currentRef = useRef<UploadHandle | null>(null);
  const draftUrlRef = useRef<string | null>(null);
  const logoUrlRef = useRef<string | null>(null);
  const unmountedRef = useRef(false);
  // Sıra kaydedilirken yeni yükleme başlatılmaz (PR #49 inceleme yorumu, 7 Ara): seçilen ya da
  // tekrar denenen dosyalar kuyrukta bekler, sıra kaydı bitince kuyruk devam eder.
  const reorderingRef = useRef(false);

  // Ekrandan çıkınca kuyruk durur: süren yükleme iptal edilir, sıradaki dosya başlatılmaz ve
  // state güncellenmez; önizleme URL'i bırakılır. Kurulumda işaret sıfırlanır (StrictMode'da
  // bileşen geliştirmede iki kez bağlanır).
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      currentRef.current?.abort();
      if (draftUrlRef.current) URL.revokeObjectURL(draftUrlRef.current);
      if (logoUrlRef.current) URL.revokeObjectURL(logoUrlRef.current);
    };
  }, []);

  function setItems(update: (current: UploadItem[]) => UploadItem[]) {
    const next = update(itemsRef.current);
    itemsRef.current = next;
    setItemsState(next);
    const busy = next.some((i) => i.state.status !== "failed");
    if (busy !== busyRef.current) {
      busyRef.current = busy;
      onUploadingChange(busy);
    }
  }

  function patch(key: string, state: UploadItemState) {
    setItems((current) => current.map((i) => (i.key === key ? { ...i, state } : i)));
  }

  async function runQueue() {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      while (!unmountedRef.current && !reorderingRef.current) {
        const next = itemsRef.current.find((i) => i.state.status === "queued");
        if (!next) break;
        patch(next.key, { status: "uploading", progress: 0 });
        write_pending_upload(productId, {
          id: next.pending_id,
          kind: next.kind,
          file_name: next.file.name,
          started_at: Date.now(),
        });
        const handle = upload({
          productId,
          uploadId: next.key,
          kind: next.kind,
          file: next.file,
          crop: next.crop,
          onProgress: (progress) => patch(next.key, { status: "uploading", progress }),
        });
        currentRef.current = handle;
        const result = await handle.promise;
        currentRef.current = null;
        // Bekleme sırasında ekran kapandıysa (iptal) sonuç işlenmez, sıradaki dosya başlatılmaz.
        if (unmountedRef.current) return;
        if (result.ok) {
          remove_pending_upload(productId, next.pending_id);
          if (result.refreshRequired) {
            setActionError("Görsel kaydedildi. Düzenlemeye devam etmeden önce sayfayı yenileyin.");
          }
          setImages((current) =>
            [...current.filter((image) => image.id !== result.image.id), result.image].sort(
              (a, b) => a.position - b.position,
            ),
          );
          setItems((current) => current.filter((i) => i.key !== next.key));
        } else {
          patch(next.key, { status: "failed", error: result.error });
        }
      }
    } finally {
      runningRef.current = false;
    }
  }

  function enqueue(kind: ImageKind, files: { file: File; crop: CropArea | null }[]) {
    if (files.length === 0) return;
    // Aynı görsel yeniden yüklenince (kapak: herhangi biri) yarım kalan kaydın işi bitmiştir.
    dismiss_interrupted(
      (entry) =>
        entry.kind === kind &&
        (kind !== "gallery" || files.some(({ file }) => file.name === entry.file_name)),
    );
    setItems((current) => [
      ...current,
      ...files.map(({ file, crop }) => ({
        key: crypto.randomUUID(),
        pending_id: crypto.randomUUID(),
        kind,
        file,
        crop,
        state: { status: "queued" } as const,
      })),
    ]);
    void runQueue();
  }

  function retry(key: string) {
    patch(key, { status: "queued" });
    void runQueue();
  }

  function remove(key: string) {
    const item = itemsRef.current.find((i) => i.key === key);
    if (item) remove_pending_upload(productId, item.pending_id);
    setItems((current) => current.filter((i) => i.key !== key));
  }

  const cover = images.find((i) => i.kind === "cover") ?? null;
  const gallery = images.filter((i) => i.kind === "gallery");
  const coverPending = items.some((i) => i.kind === "cover");
  const logo = images.find((i) => i.kind === "logo") ?? null;
  const logoPending = items.some((i) => i.kind === "logo");
  const galleryPending = items.filter((i) => i.kind === "gallery").length;
  const galleryRoom = GALLERY_LIMITS.max - gallery.length - galleryPending;
  const uploading = items.some((i) => i.state.status !== "failed");
  const missing = checkImagesComplete(images);

  function removeImage(image: ProductImageView) {
    setActionError(null);
    if (exclusive) reorderingRef.current = true;
    startManaging(async () => {
      try {
        const result = await deleteImage(productId, image.id);
        if (unmountedRef.current) return;
        if (result.ok) setImages((current) => current.filter((i) => i.id !== image.id));
        else {
          setActionError(result.error);
          if (result.images) setImages(result.images);
        }
      } finally {
        if (exclusive) {
          reorderingRef.current = false;
          if (!unmountedRef.current) void runQueue();
        }
      }
    });
  }

  const removeDisabled = managing || (exclusive && uploading);

  function moveGalleryImage(index: number, step: -1 | 1) {
    const orderedIds = moveItem(gallery, index, step).map((i) => i.id);
    setActionError(null);
    reorderingRef.current = true;
    startManaging(async () => {
      try {
        const result = await saveGalleryOrder(productId, orderedIds);
        if (unmountedRef.current) return;
        if (!result.ok) {
          setActionError(result.error);
          // Galeri başka oturumda değişmişse sunucunun döndürdüğü güncel galeri gösterilir.
          if (result.images) setImages(result.images);
          return;
        }
        // Güncel listeye uygulanır: kayıt sürerken eklenen görsel kaybolmaz.
        setImages((current) => applyGalleryOrder(current, orderedIds));
      } finally {
        reorderingRef.current = false;
        if (!unmountedRef.current) void runQueue();
      }
    });
  }

  function onGalleryFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ""; // aynı dosya tekrar seçilebilsin
    const messages: string[] = [];
    const accepted: File[] = [];
    for (const file of files) {
      const error = checkFileBeforeUpload(file);
      if (error) messages.push(`${file.name}: ${error}`);
      else if (accepted.length >= galleryRoom)
        messages.push(`${file.name}: ${IMAGE_MESSAGES.galleryFull}`);
      else accepted.push(file);
    }
    setRejected(messages);
    enqueue(
      "gallery",
      accepted.map((file) => ({ file, crop: null })),
    );
  }

  function onCoverFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const error = checkFileBeforeUpload(file);
    if (error) {
      setRejected([`${file.name}: ${error}`]);
      return;
    }
    setRejected([]);
    closeCoverDraft();
    const url = URL.createObjectURL(file);
    draftUrlRef.current = url;
    setCoverDraft({ file, url, area: null, image: null });
  }

  function closeCoverDraft() {
    if (draftUrlRef.current) URL.revokeObjectURL(draftUrlRef.current);
    draftUrlRef.current = null;
    setCoverDraft(null);
  }

  function uploadCover() {
    if (!coverDraft?.area) return;
    enqueue("cover", [{ file: coverDraft.file, crop: coverDraft.area }]);
    closeCoverDraft();
  }

  function onLogoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const error = checkFileBeforeUpload(file);
    if (error) {
      setRejected([`${file.name}: ${error}`]);
      return;
    }
    setRejected([]);
    closeLogoDraft();
    const url = URL.createObjectURL(file);
    logoUrlRef.current = url;
    setLogoDraft({ file, url, area: null, image: null });
  }

  function closeLogoDraft() {
    if (logoUrlRef.current) URL.revokeObjectURL(logoUrlRef.current);
    logoUrlRef.current = null;
    setLogoDraft(null);
  }

  function uploadLogo() {
    if (!logoDraft?.area) return;
    enqueue("logo", [{ file: logoDraft.file, crop: logoDraft.area }]);
    closeLogoDraft();
  }

  const logoDraftError = logoDraft?.image
    ? isLargeEnoughForLogo(logoDraft.image)
      ? logoDraft.area
        ? checkLogoCrop(logoDraft.area, logoDraft.image)
        : null
      : IMAGE_MESSAGES.logoTooSmall
    : null;

  const coverDraftError = coverDraft?.image
    ? isLargeEnoughForCover(coverDraft.image)
      ? coverDraft.area
        ? checkCoverCrop(coverDraft.area, coverDraft.image)
        : null
      : IMAGE_MESSAGES.coverTooSmall
    : null;

  if (locked) {
    return <LockedImages productId={productId} cover={cover} gallery={gallery} logo={logo} />;
  }

  return (
    <section className={styles.section} aria-labelledby="product-images-title">
      <h2 id="product-images-title">Görseller</h2>
      <p className={layout.muted}>
        JPEG, PNG ya da WebP; dosya başına en fazla {formatMegabytes(MAX_IMAGE_BYTES)}. Uzun kenarı
        2.000 pikselden büyük görseller küçültülür; konum gibi üst veriler (EXIF) silinir.
      </p>

      {missing.length > 0 ? (
        <Notice tone="info" role="status" title="İncelemeye göndermeden önce:">
          <ul>
            {missing.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      {actionError ? (
        <p role="alert" className={form.error}>
          <WarningIcon size={16} />
          <span>{actionError}</span>
        </p>
      ) : null}

      {rejected.length > 0 ? (
        <Notice tone="error" role="alert">
          <ul>
            {rejected.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <div className={layout.stack_tight}>
        <h3>Kapak görseli (zorunlu)</h3>
        <p className={form.help}>
          Vitrin kartında görünür. 3:1 oranında ve en az {COVER_MIN_SIZE.width}×
          {COVER_MIN_SIZE.height} piksel olmalı; farklı oranlı görselde 3:1 bir alan seçersiniz.
        </p>
        {cover ? (
          <>
            <Thumbnail productId={productId} image={cover} alt="Kapak görseli" />
            <div className={form.actions}>
              <Button
                variant="secondary"
                onClick={() => removeImage(cover)}
                disabled={removeDisabled}
              >
                Kapağı sil
              </Button>
              <span className={form.help}>
                Kapağı değiştirmek için önce silin, sonra yenisini yükleyin.
              </span>
            </div>
          </>
        ) : coverDraft ? (
          <div className={layout.stack_tight}>
            <CoverCropSelector
              src={coverDraft.url}
              onChange={(area, image) =>
                setCoverDraft((draft) => (draft ? { ...draft, area, image } : draft))
              }
            />
            {coverDraftError ? (
              <p role="alert" className={form.error}>
                <WarningIcon size={16} />
                <span>{coverDraftError}</span>
              </p>
            ) : null}
            <div className={form.actions}>
              <Button
                variant="secondary"
                onClick={uploadCover}
                disabled={!coverDraft.area || coverDraftError !== null}
              >
                Kapağı yükle
              </Button>
              <Button variant="text" onClick={closeCoverDraft}>
                Vazgeç
              </Button>
            </div>
          </div>
        ) : coverPending ? null : (
          <FilePicker id="cover-file" label="Kapak görseli seç" onChange={onCoverFile} />
        )}
        <InterruptedUploads
          entries={interrupted.filter((e) => e.kind === "cover")}
          onDismiss={(id) => dismiss_interrupted((e) => e.id === id)}
        />
      </div>

      <div className={layout.stack_tight}>
        <h3>Logo (isteğe bağlı)</h3>
        <p className={form.help}>
          Ürün ikonunda kapağın yerine görünür; yüklemezseniz kapak kullanılır. Kare ve en az{" "}
          {LOGO_MIN_SIZE.width}×{LOGO_MIN_SIZE.height} piksel olmalı.
        </p>
        {logo ? (
          <>
            <Thumbnail productId={productId} image={logo} alt="Logo" />
            <div className={form.actions}>
              <Button
                variant="secondary"
                onClick={() => removeImage(logo)}
                disabled={removeDisabled}
              >
                Logoyu sil
              </Button>
              <span className={form.help}>
                Logoyu değiştirmek için önce silin, sonra yenisini yükleyin.
              </span>
            </div>
          </>
        ) : logoDraft ? (
          <div className={layout.stack_tight}>
            <ImageCropSelector
              src={logoDraft.url}
              rule={LOGO_CROP_RULE}
              help="Alanı sürükleyerek logoda görünecek kare bölümü seçin."
              test_id="logo-cropper"
              onChange={(area, image) =>
                setLogoDraft((draft) => (draft ? { ...draft, area, image } : draft))
              }
            />
            {logoDraftError ? (
              <p role="alert" className={form.error}>
                <WarningIcon size={16} />
                <span>{logoDraftError}</span>
              </p>
            ) : null}
            <div className={form.actions}>
              <Button
                variant="secondary"
                onClick={uploadLogo}
                disabled={!logoDraft.area || logoDraftError !== null}
              >
                Logoyu yükle
              </Button>
              <Button variant="text" onClick={closeLogoDraft}>
                Vazgeç
              </Button>
            </div>
          </div>
        ) : logoPending ? null : (
          <FilePicker id="logo-file" label="Logo seç" onChange={onLogoFile} />
        )}
        <InterruptedUploads
          entries={interrupted.filter((e) => e.kind === "logo")}
          onDismiss={(id) => dismiss_interrupted((e) => e.id === id)}
        />
      </div>

      <div className={layout.stack_tight}>
        <h3>
          Galeri ekran görüntüleri (zorunlu, en az {GALLERY_LIMITS.min}, en fazla{" "}
          {GALLERY_LIMITS.max}) · {gallery.length}/{GALLERY_LIMITS.max}
        </h3>
        <p className={form.help}>Ürün detay sayfasında görünür. Galeri görselleri kırpılmaz.</p>
        {gallery.length > 0 ? (
          <ul className={styles.gallery}>
            {gallery.map((image, index) => (
              <li key={image.id} className={styles.gallery_item}>
                <Thumbnail
                  productId={productId}
                  image={image}
                  alt={`Galeri görseli ${index + 1}`}
                />
                <div className={styles.gallery_actions}>
                  <Button
                    variant="secondary"
                    className={styles.small_button}
                    aria-label={`Galeri görseli ${index + 1}: öne al`}
                    onClick={() => moveGalleryImage(index, -1)}
                    disabled={managing || uploading || index === 0}
                  >
                    Öne al
                  </Button>
                  <Button
                    variant="secondary"
                    className={styles.small_button}
                    aria-label={`Galeri görseli ${index + 1}: geri al`}
                    onClick={() => moveGalleryImage(index, 1)}
                    disabled={managing || uploading || index === gallery.length - 1}
                  >
                    Geri al
                  </Button>
                  <Button
                    variant="secondary"
                    className={styles.small_button}
                    aria-label={`Galeri görseli ${index + 1}: sil`}
                    onClick={() => removeImage(image)}
                    disabled={removeDisabled}
                  >
                    Sil
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {galleryRoom > 0 ? (
          <FilePicker
            id="gallery-files"
            label="Galeri görseli ekle"
            multiple
            onChange={onGalleryFiles}
          />
        ) : (
          <p className={form.help}>{IMAGE_MESSAGES.galleryFull}</p>
        )}
        <InterruptedUploads
          entries={interrupted.filter((e) => e.kind === "gallery")}
          onDismiss={(id) => dismiss_interrupted((e) => e.id === id)}
        />
      </div>

      {items.length > 0 ? (
        <ul className={styles.uploads} aria-label="Yüklemeler">
          {items.map((item) => (
            <ImageUploadField
              key={item.key}
              fileName={item.file.name}
              label={KIND_LABEL[item.kind]}
              state={item.state}
              onRetry={() => retry(item.key)}
              onRemove={() => remove(item.key)}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Yarıda kalan yüklemeler taslağa eklenmedi; kullanıcıdan yeniden yüklemesi istenir (AC-1.6.1-06). */
function InterruptedUploads({
  entries,
  onDismiss,
}: {
  entries: PendingUpload[];
  onDismiss: (id: string) => void;
}) {
  return entries.map((entry) => (
    <Notice key={entry.id} tone="error" role="alert">
      <p>&lsquo;{entry.file_name}&rsquo; yüklemesi tamamlanmadı, lütfen tekrar yükleyin</p>
      <div>
        <Button variant="text" onClick={() => onDismiss(entry.id)}>
          Kapat
        </Button>
      </div>
    </Notice>
  ));
}

/**
 * Kaydedilen galeri sırasını güncel listeye uygular. Sırada olmayan galeri görselleri (ör. kayıt
 * sürerken eklenen) sona eklenir; kapak olduğu gibi kalır.
 */
export function applyGalleryOrder(
  images: ProductImageView[],
  orderedIds: readonly string[],
): ProductImageView[] {
  const gallery = images.filter((i) => i.kind === "gallery");
  const byId = new Map(gallery.map((i) => [i.id, i]));
  const ordered = orderedIds.flatMap((id) => byId.get(id) ?? []);
  const rest = gallery.filter((i) => !orderedIds.includes(i.id));
  return [
    ...images.filter((i) => i.kind !== "gallery"),
    ...[...ordered, ...rest].map((image, i) => ({ ...image, position: i + 1 })),
  ];
}

/** Kilitli görünüm (revizyon incelemede): önerilen görseller, düğmesiz. */
function LockedImages({
  productId,
  cover,
  gallery,
  logo,
}: {
  productId: string;
  cover: ProductImageView | null;
  gallery: ProductImageView[];
  logo: ProductImageView | null;
}) {
  return (
    <section className={styles.section} aria-labelledby="product-images-title">
      <h2 id="product-images-title">Görseller</h2>
      <h3>Kapak görseli</h3>
      {cover ? (
        <Thumbnail productId={productId} image={cover} alt="Kapak görseli" />
      ) : (
        <p className={layout.muted}>Kapak görseli yok.</p>
      )}
      <h3>Galeri ekran görüntüleri · {gallery.length}</h3>
      {gallery.length > 0 ? (
        <ul className={styles.gallery}>
          {gallery.map((image, index) => (
            <li key={image.id}>
              <Thumbnail productId={productId} image={image} alt={`Galeri görseli ${index + 1}`} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={layout.muted}>Galeri görseli yok.</p>
      )}
      {logo ? (
        <>
          <h3>Logo</h3>
          <Thumbnail productId={productId} image={logo} alt="Logo" />
        </>
      ) : null}
    </section>
  );
}

function FilePicker({
  id,
  label,
  multiple = false,
  onChange,
}: {
  id: string;
  label: string;
  multiple?: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    // Dosya alanı bölgenin tamamını kaplar: dokunma seçici açar, sürükle-bırak tarayıcıda yerleşik.
    <div className={styles.drop}>
      <span className={styles.drop_icon} aria-hidden>
        <ImagePlus size={24} strokeWidth={1.75} />
      </span>
      <label htmlFor={id} className={styles.drop_label}>
        {label}
      </label>
      <span className={styles.drop_hint} aria-hidden>
        Sürükleyip bırakın ya da dokunup seçin
      </span>
      <input
        id={id}
        type="file"
        accept={ACCEPT}
        multiple={multiple}
        onChange={onChange}
        className={styles.drop_input}
      />
    </div>
  );
}

/**
 * Kayıtlı görselin önizlemesi. Görsel yüklenemezse (ör. bağlantı koptu · T-007 · TS-F1.2-012) kırık
 * kutu yerine açıklama ve "Yeniden göster" çıkar; bağlantı geri gelince (`online`) kendiliğinden
 * yeniden denenir. Her denemede yeni imzalı adres istenir.
 */
function Thumbnail({
  productId,
  image,
  alt,
}: {
  productId: string;
  image: ProductImageView;
  alt: string;
}) {
  const shape = image.kind === "cover" ? styles.cover : image.kind === "logo" ? styles.logo : "";
  const [preview, setPreview] = useState<{ original: string | null; url: string }>();
  const [failedUrl, setFailedUrl] = useState<string>();
  const [refreshing, setRefreshing] = useState(false);
  const pending = useRef(false);
  const url = preview?.original === image.url ? preview.url : image.url;
  const failed = !url || url === failedUrl;
  const checkInitialLoad = useCallback(
    (element: HTMLImageElement | null) => {
      // Sunucudan gelen img, React bağlanmadan önce hata vermiş olabilir.
      if (element?.complete && element.naturalWidth === 0 && url) setFailedUrl(url);
    },
    [url],
  );

  const retry = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setRefreshing(true);
    try {
      const response = await fetch(
        `${imageUploadUrl(productId)}?imageId=${encodeURIComponent(image.id)}`,
      );
      if (!response.ok) return;
      const body: { url?: string } = await response.json();
      if (body.url) {
        setPreview({ original: image.url, url: body.url });
        setFailedUrl(undefined);
      }
    } catch {
      // Bağlantı hâlâ kopuksa düğme yeni bir deneme için görünür kalır.
    } finally {
      pending.current = false;
      setRefreshing(false);
    }
  }, [productId, image.id, image.url]);

  useEffect(() => {
    if (!failed) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [failed, retry]);

  if (failed) {
    return (
      <div className={`${styles.thumb_failed} ${shape}`}>
        <p className={form.help}>
          {alt}: önizleme şu an gösterilemiyor. Bağlantınızı kontrol edin.
        </p>
        <div>
          <Button
            variant="secondary"
            aria-label={`${alt}: yeniden göster`}
            onClick={retry}
            disabled={refreshing}
          >
            {refreshing ? "Yeniden deneniyor…" : "Yeniden göster"}
          </Button>
        </div>
      </div>
    );
  }
  return (
    // next/image kullanılmaz: imzalı URL kısa ömürlüdür; görsel optimizasyonu onu önbelleğe alır
    // (ADR v8 §4.3: önbellek imza süresini aşmamalı) ve next.config'te uzak adres tanımı ister.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={checkInitialLoad}
      src={url}
      alt={alt}
      onError={() => setFailedUrl(url ?? undefined)}
      className={`${styles.thumb} ${shape}`}
    />
  );
}
