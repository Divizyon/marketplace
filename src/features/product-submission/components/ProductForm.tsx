"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { TextField } from "@/shared/ui/TextField";
import { saveDraft } from "../actions";
import {
  DRAFT_VERSION_FIELDS,
  isMaturityAllowed,
  MATURITY_LIVE_LOCKED_ERROR,
  MAX_TECHNOLOGIES,
  PRODUCT_TEXT_LIMITS,
  SLUG_LIMITS,
  SUPPORT_EMAIL_MAX,
} from "../schemas";
import type {
  MaturityOption,
  ProductDraftField,
  ProductFormOptions,
  SaveDraftState,
  SelectOption,
} from "../types";
import { CountedField } from "./CountedField";

const INITIAL_STATE: SaveDraftState = {};

/**
 * Ürün kayıt formu (US-1.1.1 · AC-1.1.1-01…05, 08). Saf bileşen: seçenekleri prop olarak alır,
 * veri okumaz. Doğrulama hataları sunucudan `fieldErrors` olarak gelir; aynı gösterim
 * (kırmızı çerçeve + mesaj) gönderim seviyesi hataları için de kullanılır.
 *
 * Ürün id'si form ilk açılışta sunucuda üretilir (`newProductId`) ve gizli alanda gider: yanıt
 * kaybolup tekrar basılırsa aynı ürün döner. İlk kayıttan dönen sürüm (`updated_at`) de gizli
 * alanda tutulur: sonraki kayıt aynı taslağı günceller, mükerrer ürün açılmaz. Kayıt sürerken
 * buton pasiftir.
 *
 * Olgunluk seviyesi (US-1.4.1): "Yayında" yalnızca `hasLiveEligibleLink` doğruysa seçilebilir;
 * yeni üründe bağlantı olamayacağı için varsayılan `false`. Kural sunucuda da aranır (saveDraft).
 */
export function ProductForm({
  options,
  newProductId,
  hasLiveEligibleLink = false,
}: {
  options: ProductFormOptions;
  newProductId: string;
  hasLiveEligibleLink?: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveDraft, INITIAL_STATE);
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState(false);
  const [technologies, setTechnologies] = useState<string[]>([]);
  const [maturity, setMaturity] = useState("");
  // Son gönderimden sonra değiştirilen alanların hatası gizlenir (düzeltilen alan kırmızı kalmasın).
  const [editedSinceSubmit, setEditedSinceSubmit] = useState<ReadonlySet<string>>(new Set());
  const errors = state.fieldErrors ?? {};
  const errorFor = (field: ProductDraftField) =>
    editedSinceSubmit.has(field) ? undefined : errors[field];

  // <form action> React 19'da gönderimden sonra formu sıfırlar; doğrulama hatasında kullanıcının
  // yazdıkları kaybolmasın diye action elle çağrılır.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setEditedSinceSubmit(new Set());
    startTransition(() => formAction(formData));
  }

  function markEdited(event: FormEvent<HTMLFormElement>) {
    const field = (event.target as HTMLInputElement).name;
    if (field && !editedSinceSubmit.has(field)) {
      setEditedSinceSubmit((current) => new Set(current).add(field));
    }
  }

  function toggleTechnology(code: string, checked: boolean) {
    setTechnologies((current) =>
      checked ? [...current, code] : current.filter((value) => value !== code),
    );
  }

  const technologyLimitReached = technologies.length >= MAX_TECHNOLOGIES;
  const technologiesError = errorFor("technologies");

  return (
    <form
      onSubmit={handleSubmit}
      onChange={markEdited}
      className="stack"
      style={{ maxWidth: "40rem" }}
      noValidate
    >
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {state.success ? (
        <p role="status" className="muted">
          Taslak kaydedildi.
        </p>
      ) : null}

      <input
        type="hidden"
        name={DRAFT_VERSION_FIELDS.id}
        value={state.product?.id ?? newProductId}
        readOnly
      />
      <input
        type="hidden"
        name={DRAFT_VERSION_FIELDS.updatedAt}
        value={state.product?.updated_at ?? ""}
        readOnly
      />

      <CountedField
        label="Ad"
        name="name"
        value={name}
        onValueChange={setName}
        {...PRODUCT_TEXT_LIMITS.name}
        error={errorFor("name")}
      />
      <CountedField
        label="Özet"
        name="summary"
        value={summary}
        onValueChange={setSummary}
        {...PRODUCT_TEXT_LIMITS.summary}
        error={errorFor("summary")}
      />

      <div className="stack" style={{ gap: "0.5rem" }}>
        <CountedField
          label="Açıklama"
          name="description"
          value={description}
          onValueChange={setDescription}
          {...PRODUCT_TEXT_LIMITS.description}
          error={errorFor("description")}
          multiline
          hidden={preview}
        />
        {preview ? (
          <div className="field">
            <span>Açıklama önizlemesi</span>
            <div data-testid="description-preview" style={{ whiteSpace: "pre-wrap" }}>
              {description.trim() ? description : <span className="muted">Açıklama boş.</span>}
            </div>
            {/* Alan önizlemede gizli olsa da hatası görünmeli. */}
            {errorFor("description") ? (
              <p role="alert" className="field-error">
                {errorFor("description")}
              </p>
            ) : null}
            {/* TODO: Markdown kütüphanesi seçilince güvenli alt kümeyle HTML'e çevrilecek. */}
            <p className="muted">
              Markdown biçimlendirmesi henüz gösterilmiyor; metin olduğu gibi görünür.
            </p>
          </div>
        ) : null}
        <button
          type="button"
          style={{ alignSelf: "flex-start" }}
          onClick={() => setPreview((p) => !p)}
        >
          {preview ? "Düzenlemeye dön" : "Önizle"}
        </button>
      </div>

      {/* Biçim ve benzersizlik sunucuda denetlenir (AC-1.1.1-06); hata slug alanına döner. */}
      <TextField
        label="Sayfa adresi (slug)"
        name="slug"
        maxLength={SLUG_LIMITS.max}
        error={errorFor("slug")}
      />

      <SelectField
        label="Kategori"
        name="category"
        options={options.categories}
        error={errorFor("category")}
      />
      <SelectField
        label="Platform"
        name="platform"
        options={options.platforms}
        error={errorFor("platform")}
      />
      <SelectField
        label="Kaynak"
        name="source"
        options={options.sources}
        error={errorFor("source")}
      />

      {/* TODO: Sprint kaynağı ortak şemayı bekliyor (AGENTS.md · Açık konular); netleşince bağlanacak. */}
      <div className="field">
        <label htmlFor="sprint">Sprint</label>
        <input id="sprint" type="text" disabled placeholder="Ortak şema netleşince eklenecek" />
      </div>

      <SelectField
        label="Partner (isteğe bağlı)"
        name="partner_id"
        options={options.partners}
        error={errorFor("partner_id")}
        emptyLabel="Partner yok"
      />

      {/* fieldset'te aria-invalid desteklenmez (ARIA 1.2); hata aria-describedby ile okunur. */}
      <fieldset
        className="field"
        data-invalid={technologiesError ? true : undefined}
        aria-describedby={technologiesError ? "technologies-error" : undefined}
      >
        <legend>
          Teknoloji etiketleri (isteğe bağlı, en fazla {MAX_TECHNOLOGIES}) · {technologies.length}/
          {MAX_TECHNOLOGIES}
        </legend>
        {options.technologies.map((t) => {
          const checked = technologies.includes(t.value);
          return (
            <label key={t.value} style={{ display: "flex", gap: "0.5rem" }}>
              <input
                type="checkbox"
                name="technologies"
                value={t.value}
                checked={checked}
                disabled={!checked && technologyLimitReached}
                onChange={(e) => toggleTechnology(t.value, e.target.checked)}
              />
              {t.label}
            </label>
          );
        })}
        {technologiesError ? (
          <p id="technologies-error" className="field-error">
            {technologiesError}
          </p>
        ) : null}
      </fieldset>

      <MaturityField
        options={options.maturity_levels}
        value={maturity}
        onValueChange={(next) => {
          setMaturity(next);
          // Düğmeyle temizleme form onChange'i tetiklemez; hata burada gizlenir.
          setEditedSinceSubmit((current) => new Set(current).add("maturity"));
        }}
        hasLiveEligibleLink={hasLiveEligibleLink}
        error={errorFor("maturity")}
      />

      {/* Uzunluk sınırı geniş (RFC 5321, Tech Lead onaylı); sayaç gösterilmez. Biçim sunucuda denetlenir. */}
      <div className="stack" style={{ gap: "0.25rem" }}>
        <TextField
          label="Destek e-postası (isteğe bağlı)"
          name="support_email"
          type="email"
          autoComplete="email"
          maxLength={SUPPORT_EMAIL_MAX}
          aria-describedby={
            errorFor("support_email")
              ? "support_email-error support_email-hint"
              : "support_email-hint"
          }
          error={errorFor("support_email")}
        />
        <p id="support_email-hint" className="muted">
          Ekibin ortak iletişim adresi girilmeli, bu adres herkese açık görünecek.
        </p>
      </div>

      <button type="submit" disabled={pending}>
        {pending ? "Kaydediliyor…" : "Taslak Kaydet"}
      </button>
    </form>
  );
}

/**
 * Açıklamalı tek seçim (AC-1.4.1-01): seviyeler veritabanı sırasıyla, açıklama yalnızca doluysa.
 * "Yayında" uygun bağlantı yoksa kilitli ve uyarılıdır (AC-1.4.1-02). Seçim isteğe bağlıdır;
 * "Seçimi kaldır" boşaltır (listede dört seviye kalır).
 */
function MaturityField({
  options,
  value,
  onValueChange,
  hasLiveEligibleLink,
  error,
}: {
  options: MaturityOption[];
  value: string;
  onValueChange: (value: string) => void;
  hasLiveEligibleLink: boolean;
  error?: string;
}) {
  const errorId = "maturity-error";
  return (
    // fieldset'te aria-invalid desteklenmez (ARIA 1.2); hata aria-describedby ile okunur.
    <fieldset
      className="field"
      data-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
    >
      <legend>Olgunluk seviyesi (isteğe bağlı)</legend>
      {options.map((o) => {
        const locked = !isMaturityAllowed(o.value, { hasLiveEligibleLink });
        const descriptionId = `maturity-${o.value}-description`;
        const lockedId = `maturity-${o.value}-locked`;
        const describedBy = [o.description ? descriptionId : null, locked ? lockedId : null]
          .filter(Boolean)
          .join(" ");
        return (
          <div key={o.value}>
            <label style={{ display: "flex", gap: "0.5rem" }}>
              <input
                type="radio"
                name="maturity"
                value={o.value}
                checked={value === o.value}
                // Kayıtlı "Yayında" seçimi bağlantı kalkınca kilitlenmez: disabled alan gönderilmez ve
                // seçim sessizce silinirdi. Gönderilir, sunucu olgunluk alanına hata döner.
                disabled={locked && value !== o.value}
                aria-describedby={describedBy || undefined}
                onChange={() => onValueChange(o.value)}
              />
              {o.label}
            </label>
            {o.description ? (
              <p id={descriptionId} className="muted">
                {o.description}
              </p>
            ) : null}
            {locked ? (
              <p id={lockedId} className="muted">
                {MATURITY_LIVE_LOCKED_ERROR}
              </p>
            ) : null}
          </div>
        );
      })}
      {value ? (
        <button type="button" style={{ alignSelf: "flex-start" }} onClick={() => onValueChange("")}>
          Seçimi kaldır
        </button>
      ) : null}
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function SelectField({
  label,
  name,
  options,
  error,
  emptyLabel = "Seçin",
}: {
  label: string;
  name: string;
  options: SelectOption[];
  error?: string;
  emptyLabel?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <select
        id={name}
        name={name}
        defaultValue=""
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      >
        <option value="">{emptyLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
