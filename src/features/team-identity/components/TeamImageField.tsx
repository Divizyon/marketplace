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
import { TEAM_IMAGE_RULES } from "../rules";
import type { TeamImage, TeamImageKind } from "../types";
import type { SendTeamImage } from "../upload-client";
import styles from "./TeamImageField.module.css";

const TEXT: Record<TeamImageKind, { title: string; help: string; crop: string; unit: string }> = {
  logo: {
    title: "Logo",
    help: "Kare, en az 256×256 piksel. Logo yoksa ekip adının baş harfleri gösterilir.",
    crop: "Alanı sürükleyerek logoda görünecek kare bölümü seçin.",
    unit: "logoyu",
  },
  cover: {
    title: "Kapak görseli",
    help: "16:9 oranında, en az 1280×720 piksel. Ekip sayfasının üstünde görünür.",
    crop: "Alanı sürükleyerek kapakta görünecek 16:9 bölümü seçin.",
    unit: "kapağı",
  },
};

type Draft = { file: File; url: string; area: CropArea | null; size: ImageSize | null };

/**
 * Tek görselin seçimi, kırpılması ve yüklenmesi (AC-7.3.2-02). Yükleme ekibi değiştirmez; sonuç
 * formdaki değere yazılır ve "Kaydet" ile ekibe bağlanır. Kırpma sunucudadır (B-14).
 */
export function TeamImageField({
  team_id,
  kind,
  value,
  on_change,
  on_busy_change,
  send,
}: {
  team_id: string;
  kind: TeamImageKind;
  value: TeamImage | null;
  on_change: (image: TeamImage | null) => void;
  /** Seçilen görsel yüklenene ya da vazgeçilene kadar form kaydetmeyi kilitler. */
  on_busy_change: (busy: boolean) => void;
  send: SendTeamImage;
}) {
  const text = TEXT[kind];
  const rule = TEAM_IMAGE_RULES[kind];
  const [draft, set_draft] = useState<Draft | null>(null);
  const [progress, set_progress] = useState<number | null>(null);
  const [error, set_error] = useState<string | null>(null);
  const draft_url = useRef<string | null>(null);
  const request = useRef<ReturnType<SendTeamImage> | null>(null);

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
    on_busy_change(false);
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
    on_busy_change(true);
  }

  async function upload() {
    if (!draft?.area) return;
    set_error(null);
    set_progress(0);
    const handle = send({
      team_id,
      kind,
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
    on_change(result.image);
  }

  const crop_error = draft?.size
    ? is_large_enough(rule, draft.size)
      ? draft.area && check_crop(rule, draft.area, draft.size)
      : rule.messages.too_small
    : null;
  const message = crop_error ?? error;
  const uploading = progress !== null;
  const input_id = `team-${kind}-file`;

  return (
    <fieldset className={form.field}>
      <legend>{text.title}</legend>
      <p className={form.help}>{text.help}</p>
      {draft ? (
        <div className={layout.stack_tight}>
          <ImageCropSelector
            src={draft.url}
            rule={rule}
            help={text.crop}
            test_id={`team-${kind}-cropper`}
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
                {error ? "Tekrar yükle" : `Bu ${text.unit} kullan`}
              </Button>
              <Button variant="text" onClick={close_draft}>
                Vazgeç
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          {value ? (
            value.url ? (
              // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={value.url}
                alt={`${text.title} önizlemesi`}
                className={kind === "logo" ? styles.logo : styles.cover}
              />
            ) : (
              <p className={form.help}>Görsel kayıtlı, önizlemesi şu an gösterilemiyor.</p>
            )
          ) : null}
          <div className={form.actions}>
            <label htmlFor={input_id} className={styles.picker}>
              {value ? `${text.title}: yenisini seç` : `${text.title}: dosya seç`}
            </label>
            <input
              id={input_id}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES.join(",")}
              onChange={choose}
            />
            {value ? (
              <Button
                variant="text"
                aria-label={`${text.title}: kaldır`}
                onClick={() => on_change(null)}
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
    </fieldset>
  );
}
