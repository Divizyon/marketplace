"use client";

import { useState, useTransition, type FormEvent } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { TextField } from "@/shared/ui/TextField";
import { checkProductLinks, saveProductLinks } from "../links-actions";
import {
  isCheckedLinkType,
  LINK_TITLE_LIMITS,
  LINK_VERSION_FIELDS,
  linkFieldName,
  parseProductLinks,
  VIDEO_FIELD,
} from "../links-schemas";
import type {
  LinkFieldErrors,
  LinkFieldName,
  LinkType,
  LinkTypeOption,
  ProductLink,
} from "../links-types";

type LinkValues = Record<string, { title: string; url: string }>;

const SAVE_FAILED = "Bağlantılar şu an kaydedilemedi. Lütfen tekrar deneyin.";
const CHECK_FAILED = "Bağlantı kontrolü şu an yapılamadı. Lütfen tekrar deneyin.";

/** Zamanlar UTC saklanır, Europe/Istanbul gösterilir (AGENTS.md · İsimlendirme). */
const checkedAtFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

/**
 * Bağlantılar ve tanıtım videosu formu (US-1.2.2 · AC-1.2.2-01…04, 06). Saf bileşen: veriyi prop
 * olarak alır, veri okumaz.
 *
 * - Her tür için tek satır (başlık + adres): her türden en fazla 1 bağlantı. İkisi de boş satır
 *   kaydedilince bağlantı silinir.
 * - Kaydetmeden önce aynı doğrulama istemcide çalışır (uyarı); asıl kontrol sunucudadır.
 * - Kayıt kontrolü beklemez (B-15): başarılı kayıttan sonra kontrol ayrıca çağrılır, sürerken
 *   "Kontrol ediliyor…" görünür (saklanmaz). "Tekrar kontrol et" aynı kontrolü çalıştırır.
 * - Kayıt hatasında mesaj gösterilir, girilenler korunur, kaydet butonu tekrar denemeye açıktır.
 */
export function ProductLinksForm({
  productId,
  updatedAt,
  options,
  links,
  videoUrl,
}: {
  productId: string;
  updatedAt: string;
  options: LinkTypeOption[];
  links: ProductLink[];
  videoUrl: string | null;
}) {
  const [values, setValues] = useState<LinkValues>(() =>
    Object.fromEntries(
      options.map(({ value }) => {
        const link = links.find((l) => l.link_type === value);
        return [value, { title: link?.title ?? "", url: link?.url ?? "" }];
      }),
    ),
  );
  const [video, setVideo] = useState(videoUrl ?? "");
  const [version, setVersion] = useState(updatedAt);
  const [saved, setSaved] = useState<ProductLink[]>(links);
  const [fieldErrors, setFieldErrors] = useState<LinkFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [saving, startSaving] = useTransition();
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  const allowedTypes = options.map((o) => o.value);
  const hasCheckableLinks = saved.some((l) => isCheckedLinkType(l.link_type));

  function clearError(field: LinkFieldName) {
    if (!fieldErrors[field]) return;
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function setLinkValue(type: LinkType, part: "title" | "url", value: string) {
    setValues((current) => ({ ...current, [type]: { ...current[type], [part]: value } }));
    clearError(linkFieldName(type, part));
    setSuccess(false);
  }

  function clearLink(type: LinkType) {
    setValues((current) => ({ ...current, [type]: { title: "", url: "" } }));
    clearError(linkFieldName(type, "title"));
    clearError(linkFieldName(type, "url"));
    setSuccess(false);
  }

  async function runCheck() {
    setChecking(true);
    setCheckError(null);
    try {
      const result = await checkProductLinks(productId);
      if (!result.ok) {
        setCheckError(result.error);
        return;
      }
      setSaved((current) =>
        current.map((link) => {
          const hit = result.data.find((r) => r.link_type === link.link_type);
          return hit
            ? { ...link, check_status: hit.check_status, checked_at: hit.checked_at }
            : link;
        }),
      );
    } catch {
      setCheckError(CHECK_FAILED);
    } finally {
      setChecking(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError(null);
    setSuccess(false);

    const local = parseProductLinks(formData, allowedTypes);
    if (!local.ok) {
      setFieldErrors(local.fieldErrors);
      return;
    }
    setFieldErrors({});

    startSaving(async () => {
      try {
        const next = await saveProductLinks(formData);
        if (next.fieldErrors) setFieldErrors(next.fieldErrors);
        if (next.error) setError(next.error);
        if (!next.success || !next.updated_at) return;

        setVersion(next.updated_at);
        const nextLinks = next.links ?? saved;
        setSaved(nextLinks);
        setSuccess(true);
        if (nextLinks.some((l) => isCheckedLinkType(l.link_type))) void runCheck();
      } catch {
        setError(SAVE_FAILED);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="stack" style={{ maxWidth: "40rem" }} noValidate>
      {error ? <ErrorMessage message={error} /> : null}
      {success ? (
        <p role="status" className="muted">
          Bağlantılar kaydedildi.
        </p>
      ) : null}

      <input type="hidden" name={LINK_VERSION_FIELDS.id} value={productId} readOnly />
      <input type="hidden" name={LINK_VERSION_FIELDS.updatedAt} value={version} readOnly />

      <p className="muted">
        Her türden en fazla 1 bağlantı ekleyebilirsiniz; adres https:// ile başlamalıdır. İncelemeye
        göndermek için en az 1 çalışan Canlı Demo, App Store ya da Play Store bağlantısı gerekir.
      </p>

      {options.map(({ value: type, label }) => {
        const current = values[type] ?? { title: "", url: "" };
        const savedLink = saved.find((l) => l.link_type === type);
        return (
          <fieldset key={type} className="stack" style={{ gap: "0.5rem" }} data-link-type={type}>
            <legend>{label}</legend>
            <TextField
              label="Başlık"
              id={`${type}-title`}
              name={linkFieldName(type, "title")}
              value={current.title}
              onChange={(e) => setLinkValue(type, "title", e.target.value)}
              maxLength={LINK_TITLE_LIMITS.max}
              error={fieldErrors[linkFieldName(type, "title")]}
            />
            <TextField
              label="Adres"
              id={`${type}-url`}
              name={linkFieldName(type, "url")}
              type="url"
              inputMode="url"
              placeholder="https://"
              value={current.url}
              onChange={(e) => setLinkValue(type, "url", e.target.value)}
              error={fieldErrors[linkFieldName(type, "url")]}
            />
            {isCheckedLinkType(type) ? (
              <CheckStatus
                link={savedLink}
                currentUrl={current.url}
                checking={checking}
                label={label}
              />
            ) : null}
            {current.title || current.url ? (
              <div>
                <button type="button" onClick={() => clearLink(type)}>
                  {label} bağlantısını kaldır
                </button>
              </div>
            ) : null}
          </fieldset>
        );
      })}

      <fieldset className="stack" style={{ gap: "0.5rem" }}>
        <legend>Tanıtım videosu (isteğe bağlı)</legend>
        <TextField
          label="YouTube ya da Loom bağlantısı"
          name={VIDEO_FIELD}
          type="url"
          inputMode="url"
          placeholder="https://www.youtube.com/watch?v=…"
          value={video}
          onChange={(e) => {
            setVideo(e.target.value);
            clearError(VIDEO_FIELD);
            setSuccess(false);
          }}
          error={fieldErrors[VIDEO_FIELD]}
        />
        <p className="muted">Dosya yüklenmez; en fazla 1 video eklenebilir.</p>
      </fieldset>

      {checkError ? <ErrorMessage message={checkError} /> : null}

      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="submit" disabled={saving}>
          {saving ? "Kaydediliyor…" : "Bağlantıları kaydet"}
        </button>
        <button
          type="button"
          onClick={() => void runCheck()}
          disabled={checking || saving || !hasCheckableLinks}
        >
          Tekrar kontrol et
        </button>
      </div>
    </form>
  );
}

/** Kayıtlı bağlantının kontrol durumu (B-15). Ekrandaki adres kayıtlı adresten farklıysa henüz kontrol edilmez. */
function CheckStatus({
  link,
  currentUrl,
  checking,
  label,
}: {
  link: ProductLink | undefined;
  currentUrl: string;
  checking: boolean;
  label: string;
}) {
  if (!link) return null;
  let text: string;
  let failed = false;
  if (currentUrl.trim() !== link.url) text = "Kaydedilince kontrol edilecek";
  else if (checking) text = "Kontrol ediliyor…";
  else if (link.check_status === "ok") text = `Erişilebilir · ${formatCheckedAt(link.checked_at)}`;
  else if (link.check_status === "failed") {
    text = `Hatalı: bağlantıya erişilemedi · ${formatCheckedAt(link.checked_at)}`;
    failed = true;
  } else text = "Kontrol edilmedi";

  return (
    <p
      role="status"
      aria-label={`${label} kontrol durumu`}
      className={failed ? "field-error" : "muted"}
    >
      {text}
    </p>
  );
}

function formatCheckedAt(value: string | null): string {
  return value ? checkedAtFormatter.format(new Date(value)) : "";
}
