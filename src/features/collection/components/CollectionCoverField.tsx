"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import { append_crop } from "@/shared/images/crop-form";
import { ImageCropSelector } from "@/shared/images/ImageCropSelector";
import {
  ACCEPTED_IMAGE_TYPES,
  check_crop,
  check_file_before_upload,
  is_large_enough,
} from "@/shared/images/rules";
import type { CropArea, ImageSize } from "@/shared/images/types";
import { send_image_form, type UploadFailure } from "@/shared/images/upload";
import { Button } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import layout from "@/shared/ui/layout.module.css";
import { remove_collection_cover } from "../cover-actions";
import {
  COLLECTION_COVER_FAILED,
  COLLECTION_COVER_RULE,
  type CollectionCoverImage,
  type CollectionCoverResponse,
} from "../cover-rules";
import { is_network_error } from "../network";
import { COLLECTION_PATH } from "../paths";
import { COLLECTION_NETWORK_ERROR } from "../types";
import styles from "./CollectionCoverField.module.css";
import { useCollectionVersion } from "./CollectionVersion";

type Draft = { file: File; url: string; area: CropArea | null; size: ImageSize | null };
type Success = Extract<CollectionCoverResponse, { ok: true }>;

export type SendCollectionCover = (request: {
  collection_id: string;
  version: string;
  file: File;
  crop: CropArea;
  on_progress: (fraction: number) => void;
}) => { promise: Promise<Success | UploadFailure>; abort: () => void };

/** Kapağı gönderir (docs/kararlar.md · B-14): istek başına tek dosya, kırpma sunucuda. */
export const send_collection_cover: SendCollectionCover = ({
  collection_id,
  version,
  file,
  crop,
  on_progress,
}) => {
  const form_data = new FormData();
  form_data.append("file", file);
  form_data.append("version", version);
  append_crop(form_data, crop);
  return send_image_form<Success>({
    url: `${COLLECTION_PATH(collection_id)}/cover`,
    form_data,
    on_progress,
  });
};

type Props = {
  collection_id: string;
  updated_at: string;
  initial_cover: CollectionCoverImage | null;
  /** Testte değiştirilir. */
  send?: SendCollectionCover;
};

/**
 * Koleksiyon kapağı (AC-8.1.1-01): 16:9, en az 1280×720. Seçilen alan sunucuda kırpılır (B-14).
 * Kapak yüklenince ya da kaldırılınca hemen kaydedilir; yazma ekranın ortak sürümüne koşulludur
 * ve yeni sürümü paylaşır (`CollectionVersion`), bilgi formundaki kaydedilmemiş girdiler korunur.
 */
export function CollectionCoverField({
  collection_id,
  updated_at,
  initial_cover,
  send = send_collection_cover,
}: Props) {
  const [version, set_version] = useCollectionVersion(updated_at);
  const [cover, set_cover] = useState(initial_cover);
  const [draft, set_draft] = useState<Draft | null>(null);
  const [progress, set_progress] = useState<number | null>(null);
  const [error, set_error] = useState<string | null>(null);
  const [removing, start_remove] = useTransition();
  const draft_url = useRef<string | null>(null);
  const request = useRef<ReturnType<SendCollectionCover> | null>(null);

  // Ekrandan çıkınca süren yükleme iptal edilir, önizleme adresi bırakılır.
  useEffect(
    () => () => {
      request.current?.abort();
      if (draft_url.current) URL.revokeObjectURL(draft_url.current);
    },
    [],
  );

  function close_draft() {
    if (draft_url.current) URL.revokeObjectURL(draft_url.current);
    draft_url.current = null;
    set_draft(null);
    set_error(null);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // aynı dosya tekrar seçilebilsin
    if (!file) return;
    close_draft();
    const file_error = check_file_before_upload(file);
    set_error(file_error);
    if (file_error) return;
    const url = URL.createObjectURL(file);
    draft_url.current = url;
    set_draft({ file, url, area: null, size: null });
  }

  async function upload() {
    if (!draft?.area) return;
    set_error(null);
    set_progress(0);
    const handle = send({
      collection_id,
      version,
      file: draft.file,
      crop: draft.area,
      on_progress: set_progress,
    });
    request.current = handle;
    const result = await handle.promise;
    request.current = null;
    set_progress(null);
    if (!result.ok) {
      // Seçim durur: kullanıcı aynı dosyayla tekrar dener.
      set_error(result.error);
      return;
    }
    close_draft();
    set_cover(result.image);
    set_version(result.updated_at);
  }

  function remove() {
    set_error(null);
    start_remove(async () => {
      try {
        const result = await remove_collection_cover(collection_id, version);
        if (!result.ok) {
          set_error(result.error);
          return;
        }
        set_cover(null);
        set_version(result.updated_at);
      } catch (cause) {
        set_error(is_network_error(cause) ? COLLECTION_NETWORK_ERROR : COLLECTION_COVER_FAILED);
      }
    });
  }

  const rule = COLLECTION_COVER_RULE;
  const crop_error = draft?.size
    ? is_large_enough(rule, draft.size)
      ? draft.area && check_crop(rule, draft.area, draft.size)
      : rule.messages.too_small
    : null;
  const message = crop_error ?? error;
  const uploading = progress !== null;

  return (
    <section className={layout.stack} aria-labelledby="collection-cover-title">
      <h2 id="collection-cover-title">Kapak</h2>
      <p className={form.help}>
        16:9 oranında, en az 1280×720 piksel. Kartta, öne çıkan alanda ve koleksiyon sayfasında
        görünür. Seçtiğin görsel hemen kaydedilir.
      </p>
      {draft ? (
        <div className={layout.stack_tight}>
          <ImageCropSelector
            src={draft.url}
            rule={rule}
            help="Alanı sürükleyerek kapakta görünecek 16:9 bölümü seç."
            test_id="collection-cover-cropper"
            onChange={(area, size) =>
              set_draft((current) => (current ? { ...current, area, size } : current))
            }
          />
          {uploading ? (
            <>
              <progress
                max={100}
                value={Math.round(progress * 100)}
                aria-label={`${draft.file.name} yükleniyor`}
                className={styles.progress}
              />
              <span className={form.help} aria-live="polite">
                {`Yükleniyor… %${Math.round(progress * 100)}`}
              </span>
            </>
          ) : (
            <div className={form.actions}>
              <Button
                variant="secondary"
                disabled={!draft.area || crop_error !== null}
                onClick={() => void upload()}
              >
                {error ? "Tekrar yükle" : "Bu kapağı kullan"}
              </Button>
              <Button variant="text" onClick={close_draft}>
                Vazgeç
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          {cover ? (
            cover.url ? (
              // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover.url} alt="Kapak önizlemesi" className={styles.cover} />
            ) : (
              <p className={form.help}>Kapak kayıtlı, önizlemesi şu an gösterilemiyor.</p>
            )
          ) : null}
          <div className={form.actions}>
            <label htmlFor="collection-cover-file" className={styles.picker}>
              {cover ? "Kapak: yenisini seç" : "Kapak: dosya seç"}
            </label>
            <input
              id="collection-cover-file"
              type="file"
              accept={ACCEPTED_IMAGE_TYPES.join(",")}
              disabled={removing}
              onChange={choose}
            />
            {cover ? (
              <Button
                variant="text"
                aria-label="Kapağı kaldır"
                disabled={removing}
                onClick={remove}
              >
                Kaldır
              </Button>
            ) : null}
          </div>
        </>
      )}
      {message ? (
        <p role="alert" className={form.error}>
          <WarningIcon size={16} />
          <span>{message}</span>
        </p>
      ) : null}
    </section>
  );
}
