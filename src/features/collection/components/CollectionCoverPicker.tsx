"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImageCropSelector } from "@/shared/images/ImageCropSelector";
import {
  ACCEPTED_IMAGE_TYPES,
  check_crop,
  check_file_before_upload,
  is_large_enough,
} from "@/shared/images/rules";
import type { CropArea, ImageSize } from "@/shared/images/types";
import { Button } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import layout from "@/shared/ui/layout.module.css";
import { COLLECTION_COVER_RULE } from "../cover-rules";
import styles from "./CollectionCoverField.module.css";

/** Seçilen ama henüz gönderilmemiş kapak. */
export type CoverDraft = { file: File; area: CropArea | null; size: ImageSize | null };

/** Seçilen alan kurala uymuyorsa mesajı; görsel henüz okunmadıysa `null`. */
export function cover_draft_error(draft: CoverDraft): string | null {
  const rule = COLLECTION_COVER_RULE;
  if (!draft.size) return null;
  if (!is_large_enough(rule, draft.size)) return rule.messages.too_small;
  return draft.area ? check_crop(rule, draft.area, draft.size) : rule.messages.missing;
}

type Props = {
  /** Seçim ya da alan her değiştiğinde; seçim kaldırılınca `null`. */
  on_change: (draft: CoverDraft | null) => void;
  disabled?: boolean;
  /** Gönderimde bulunan hata (ör. alan seçilmedi). */
  error?: string | null;
};

/**
 * Oluşturma formundaki kapak (AC-8.1.1-01): görsel seçilir ve 16:9 alan işaretlenir, gönderilmez.
 * Dosya yolu koleksiyon kimliğini içerdiği için kapak, koleksiyon oluştuktan sonra düzenleme
 * ekranıyla aynı yoldan yüklenir (`CollectionForm`). Kural ve görünüm `CollectionCoverField` ile aynıdır.
 */
export function CollectionCoverPicker({ on_change, disabled = false, error = null }: Props) {
  const [draft, set_draft] = useState<(CoverDraft & { url: string }) | null>(null);
  const [file_error, set_file_error] = useState<string | null>(null);
  const url = useRef<string | null>(null);

  // Ekrandan çıkınca önizleme adresi bırakılır.
  useEffect(
    () => () => {
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );

  function update(next: (CoverDraft & { url: string }) | null) {
    set_draft(next);
    on_change(next ? { file: next.file, area: next.area, size: next.size } : null);
  }

  function clear() {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
    update(null);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // aynı dosya tekrar seçilebilsin
    if (!file) return;
    clear();
    const problem = check_file_before_upload(file);
    set_file_error(problem);
    if (problem) return;
    url.current = URL.createObjectURL(file);
    update({ file, url: url.current, area: null, size: null });
  }

  const message = (draft && cover_draft_error(draft)) ?? file_error ?? error;

  return (
    <fieldset className={form.field}>
      <legend>Kapak</legend>
      <p className={form.help}>
        İsteğe bağlı. 16:9 oranında, en az 1280×720 piksel. Koleksiyon oluşturulunca yüklenir;
        sonradan düzenleme ekranından değiştirebilirsin.
      </p>
      {draft ? (
        <div className={layout.stack_tight}>
          <ImageCropSelector
            src={draft.url}
            rule={COLLECTION_COVER_RULE}
            help="Alanı sürükleyerek kapakta görünecek 16:9 bölümü seç."
            test_id="collection-cover-cropper"
            onChange={(area, size) => update({ ...draft, area, size })}
          />
          <div className={form.actions}>
            <Button variant="text" disabled={disabled} onClick={clear}>
              Kapağı kaldır
            </Button>
          </div>
        </div>
      ) : (
        <div className={form.actions}>
          <label htmlFor="collection-cover-file" className={styles.picker}>
            Kapak: dosya seç
          </label>
          <input
            id="collection-cover-file"
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(",")}
            disabled={disabled}
            onChange={choose}
          />
        </div>
      )}
      {message ? (
        <p role="alert" className={form.error}>
          <WarningIcon size={16} />
          <span>{message}</span>
        </p>
      ) : null}
    </fieldset>
  );
}
