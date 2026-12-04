"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { TextField } from "@/shared/ui/TextField";
import { validateProductDraft } from "../actions";
import { MAX_TECHNOLOGIES, PRODUCT_TEXT_LIMITS } from "../schemas";
import type { ProductFormOptions, SelectOption } from "../types";
import { CountedField } from "./CountedField";

/**
 * Ürün kayıt formu (US-1.1.1 · AC-1.1.1-01…05). Saf bileşen: seçenekleri prop olarak alır,
 * veri okumaz. Doğrulama hataları sunucudan `fieldErrors` olarak gelir; aynı gösterim
 * (kırmızı çerçeve + mesaj) gönderim seviyesi hataları için de kullanılır (T-002).
 */
export function ProductForm({ options }: { options: ProductFormOptions }) {
  const [state, formAction, pending] = useActionState(validateProductDraft, INITIAL_FORM_STATE);
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState(false);
  const [technologies, setTechnologies] = useState<string[]>([]);
  const errors = state.fieldErrors ?? {};

  // <form action> React 19'da gönderimden sonra formu sıfırlar; doğrulama hatasında kullanıcının
  // yazdıkları kaybolmasın diye action elle çağrılır.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  function toggleTechnology(code: string, checked: boolean) {
    setTechnologies((current) =>
      checked ? [...current, code] : current.filter((value) => value !== code),
    );
  }

  const technologyLimitReached = technologies.length >= MAX_TECHNOLOGIES;

  return (
    <form onSubmit={handleSubmit} className="stack" style={{ maxWidth: "40rem" }} noValidate>
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {state.success ? (
        <p role="status" className="muted">
          Alanlar taslak için geçerli. Kaydetme henüz etkin değil.
        </p>
      ) : null}

      <CountedField
        label="Ad"
        name="name"
        value={name}
        onValueChange={setName}
        {...PRODUCT_TEXT_LIMITS.name}
        error={errors.name}
      />
      <CountedField
        label="Özet"
        name="summary"
        value={summary}
        onValueChange={setSummary}
        {...PRODUCT_TEXT_LIMITS.summary}
        error={errors.summary}
      />

      <div className="stack" style={{ gap: "0.5rem" }}>
        <CountedField
          label="Açıklama"
          name="description"
          value={description}
          onValueChange={setDescription}
          {...PRODUCT_TEXT_LIMITS.description}
          error={errors.description}
          multiline
          hidden={preview}
        />
        {preview ? (
          <div className="field">
            <span>Açıklama önizlemesi</span>
            <div data-testid="description-preview" style={{ whiteSpace: "pre-wrap" }}>
              {description.trim() ? description : <span className="muted">Açıklama boş.</span>}
            </div>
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

      {/* TODO(ADR v8 §4.4): slug biçimi ve sınırı; benzersizlik kontrolü T-002 (AC-1.1.1-06). */}
      <TextField label="Sayfa adresi (slug)" name="slug" error={errors.slug} />

      <SelectField
        label="Kategori"
        name="category"
        options={options.categories}
        error={errors.category}
      />
      <SelectField
        label="Platform"
        name="platform"
        options={options.platforms}
        error={errors.platform}
      />
      <SelectField label="Kaynak" name="source" options={options.sources} error={errors.source} />

      {/* TODO: Sprint kaynağı ortak şemayı bekliyor (AGENTS.md · Açık konular); netleşince bağlanacak. */}
      <div className="field">
        <label htmlFor="sprint">Sprint</label>
        <input id="sprint" type="text" disabled placeholder="Ortak şema netleşince eklenecek" />
      </div>

      <SelectField
        label="Partner (isteğe bağlı)"
        name="partner_id"
        options={options.partners}
        error={errors.partner_id}
        emptyLabel="Partner yok"
      />

      <fieldset
        className="field"
        aria-invalid={errors.technologies ? true : undefined}
        aria-describedby={errors.technologies ? "technologies-error" : undefined}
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
        {errors.technologies ? (
          <p id="technologies-error" className="field-error">
            {errors.technologies}
          </p>
        ) : null}
      </fieldset>

      <button type="submit" disabled={pending}>
        {pending ? "Denetleniyor…" : "Taslak Kaydet"}
      </button>
    </form>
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
