"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useLayoutEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { formatDate } from "@/shared/format";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { TextField } from "@/shared/ui/TextField";
import { saveDraft } from "../actions";
import { REVISION_VERSION_FIELDS } from "../revision-schemas";
import type { RevisionActionState, RevisionVersion } from "../revision-types";
import {
  DRAFT_VERSION_FIELDS,
  MAX_TECHNOLOGIES,
  PRODUCT_TEXT_LIMITS,
  SLUG_LIMITS,
  SUPPORT_EMAIL_MAX,
} from "../schemas";
import { type ChecklistField, readChecklistFields } from "../submission-checklist";
import type {
  DraftVersion,
  ProductDraft,
  ProductDraftField,
  ProductFieldErrors,
  ProductFormOptions,
  SaveDraftState,
  SelectOption,
} from "../types";
import { useDraftAutosave } from "../useDraftAutosave";
import { CountedField } from "./CountedField";
import { MaturityField } from "./MaturityField";
import { SubmitRevisionForm } from "./SubmitRevisionForm";

/** İki modun ortak durumu: taslakta `product`, revizyonda `revision` ve `hasChanges` dolar. */
type FormActionState = SaveDraftState & RevisionActionState;
type FormAction = (prev: FormActionState, formData: FormData) => Promise<FormActionState>;

const INITIAL_STATE: FormActionState = {};

/** Geri çevirmede işaretlenen alanın açıklaması (AC-1.5.2-04); gerekçe formun üstünde gösterilir. */
export const MARKED_FIELD_ERROR = "Program Ekibi bu alanı düzeltilmesi için işaretledi.";

/**
 * Düzenleme ekranında formun kayıtlı bilgilerle dolu açılması (US-1.1.2 · AC-1.1.2-01).
 * `updatedAt` kaydedilmiş sürümdür; "Taslak Kaydet" koşullu güncellemeyi bununla yapar.
 * Düzenlemede `newProductId` mevcut ürünün id'sidir.
 */
export type ProductFormInitial = { values: ProductDraft; updatedAt: string };

/** Kaydedilmiş taslak revizyon: sürümü ve en az bir değişiklik içerip içermediği. */
export type SavedRevision = RevisionVersion & { hasChanges: boolean };

/**
 * Yayındaki ürün güncellemesi (T-006 · US-1.1.5). Sunucu action'ları prop olarak gelir (sayfa
 * verir); form yalnızca tiplerini bilir. `current` açık taslak revizyondur, yoksa `null`.
 * `locked`: revizyon incelemede, alanlar kilitli ve kaydetme yok.
 */
export type ProductFormRevision = {
  actions: {
    save: (prev: RevisionActionState, formData: FormData) => Promise<RevisionActionState>;
    submit: (prev: RevisionActionState, formData: FormData) => Promise<RevisionActionState>;
  };
  current: SavedRevision | null;
  locked?: boolean;
  /**
   * Formun dışında kaydedilen sürüm (görsel bölümü · T-008). Değişince form bu sürümü bilir: sonraki
   * kayıt ve "İncelemeye Gönder" onunla koşullu yapılır, sahte çakışma olmaz.
   */
  external?: SavedRevision | null;
  /** Formun bildiği sürüm değişince (kendi kaydı ya da `external`) bildirilir. */
  onSaved?: (revision: SavedRevision) => void;
};

type ProductFormProps = {
  options: ProductFormOptions;
  /** Taslakta yeni ya da mevcut ürünün id'si; revizyonda yayındaki ürünün id'si. */
  newProductId: string;
  hasLiveEligibleLink?: boolean;
} & (
  | {
      mode?: "draft";
      initial?: ProductFormInitial;
      revision?: never;
      /** Her başarılı kayıtta yeni sürüm bildirilir (ör. silme düğmesi güncel sürümle çalışsın). */
      onSaved?: (version: DraftVersion) => void;
      /** Görsel yüklemesi sürerken kaydetme kilitli (AC-1.2.1-04). */
      saveBlocked?: boolean;
      /** Her alan değişikliğinde formdaki o anki değerler (canlı kontrol listesi · AC-1.5.1-02). */
      onFieldsChange?: (fields: Record<ChecklistField, string | null>) => void;
      /** Kaydedilmemiş değişiklik durumu değişince bildirilir ("İncelemeye Gönder" pasifliği). */
      onDirtyChange?: (dirty: boolean) => void;
      /**
       * Dışarıdan gelen alan hataları: kontrol listesinden seçilen ya da gönderimde reddedilen alanlar
       * (AC-1.5.1-03, AC-1.5.2-02). Çağıran düzelen alanı listeden çıkarır.
       */
      externalErrors?: ProductFieldErrors;
      /** Program Ekibi'nin geri çevirmede işaretlediği alanlar (AC-1.5.2-04); alan değişene kadar kırmızı. */
      markedFields?: readonly string[];
    }
  | {
      mode: "revision";
      initial: ProductFormInitial;
      revision: ProductFormRevision;
      /** Revizyonda yok: kayıt sonucu taslak sürümü değil, revizyon sürümüdür. */
      onSaved?: never;
      /** Görsel yüklemesi sürerken kaydetme kilitli (T-008): ikisi aynı revizyon sürümünü kullanır. */
      saveBlocked?: boolean;
      onFieldsChange?: never;
      onDirtyChange?: never;
      externalErrors?: never;
      markedFields?: never;
    }
);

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
 *
 * `mode="revision"` (T-006): yayındaki ürün. Kayıt `revision.actions.save` (saveRevision) ile
 * revizyona gider; slug salt okunur, olgunluk seviyesi formda yoktur (ayrı kontrol, incelemesiz).
 * Kayıttan sonra "İncelemeye Gönder" ayrı formdadır. Taslak modu (varsayılan) değişmez.
 */
export function ProductForm({
  options,
  newProductId,
  hasLiveEligibleLink = false,
  initial,
  mode = "draft",
  revision,
  onSaved,
  saveBlocked = false,
  onFieldsChange,
  onDirtyChange,
  externalErrors,
  markedFields,
}: ProductFormProps) {
  const isRevision = mode === "revision" && revision !== undefined;
  const locked = isRevision && revision.locked === true;
  // Mod bileşenin ömrü boyunca değişmez; action bu yüzden ilk render'da seçilir.
  const action = (isRevision ? revision.actions.save : saveDraft) as FormAction;
  const [revisionState, formAction, revisionPending] = useActionState(action, INITIAL_STATE);
  // T-015 A: oturum yönlendirmesi ve yeni ürün yedeği çözülene kadar düzenleme kayıt başlatmaz.
  const draft = useDraftAutosave({ save: saveDraft, automatic: false, saveBlocked });
  const state = isRevision ? revisionState : draft.state;
  const pending = isRevision ? revisionPending : draft.pending;
  // Revizyonda son başarılı kaydın sürümü; hata yanıtı bilinen sürümü silmez.
  const [savedRevision, setSavedRevision] = useState<SavedRevision | null>(
    isRevision ? revision.current : null,
  );
  // Görsel bölümünün kaydı (T-008): form yeni sürümü bilir.
  const externalRevision = isRevision ? revision.external : undefined;
  const [seenExternal, setSeenExternal] = useState(externalRevision);
  if (externalRevision !== seenExternal) {
    setSeenExternal(externalRevision);
    if (externalRevision) setSavedRevision(externalRevision);
  }
  const onRevisionSaved = isRevision ? revision.onSaved : undefined;
  useEffect(() => {
    if (savedRevision) onRevisionSaved?.(savedRevision);
  }, [savedRevision, onRevisionSaved]);
  const values = initial?.values;
  const [name, setName] = useState(values?.name ?? "");
  const [summary, setSummary] = useState(values?.summary ?? "");
  const [description, setDescription] = useState(values?.description ?? "");
  const [preview, setPreview] = useState(false);
  const [technologies, setTechnologies] = useState<string[]>(values?.technologies ?? []);
  const [maturity, setMaturity] = useState(values?.maturity ?? "");
  // Çıkış uyarısı yalnızca düzenlemede (AC-1.1.2-07): son başarılı kayıttan sonra değişiklik var mı.
  // shortcut: yalnızca sekme kapatma/yenileme yakalanır, uygulama içi link tıklaması yakalanmaz (Next.js App Router'da olay yok); istenirse tıklama yakalama eklenir.
  const [revisionDirty, setRevisionDirty] = useState(false);
  const [revisionEditVersion, setRevisionEditVersion] = useState(0);
  const [submittedRevisionVersion, setSubmittedRevisionVersion] = useState(0);
  const dirty = isRevision ? revisionDirty : draft.dirty;
  const [seenState, setSeenState] = useState(revisionState);
  if (seenState !== revisionState) {
    setSeenState(revisionState);
    if (revisionState.success && revisionEditVersion === submittedRevisionVersion) {
      setRevisionDirty(false);
    }
    if (revisionState.success && revisionState.revision) {
      setSavedRevision({
        ...revisionState.revision,
        hasChanges: revisionState.hasChanges ?? false,
      });
    }
  }
  useLayoutEffect(() => {
    if (!initial || !dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [initial, dirty]);
  // Yalnızca taslak modunda (#45): revizyonun kayıt sonucu taslak sürümü değildir.
  useEffect(() => {
    if (!isRevision && state.success && state.product) onSaved?.(state.product);
  }, [state, onSaved, isRevision]);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  // Son gönderimden sonra değiştirilen alanların hatası gizlenir (düzeltilen alan kırmızı kalmasın).
  const [editedSinceSubmit, setEditedSinceSubmit] = useState<ReadonlySet<string>>(new Set());
  // Açılıştan beri değiştirilen alanlar: geri çevirmede işaretlenen alanın vurgusu ilk değişiklikte kalkar.
  const [editedSinceLoad, setEditedSinceLoad] = useState<ReadonlySet<string>>(new Set());
  const errors = state.fieldErrors ?? {};
  // Sıra: kayıt hatası, dışarıdan gelen hata (liste/gönderim), geri çevirme işareti.
  const errorFor = (field: ProductDraftField) =>
    (editedSinceSubmit.has(field) ? undefined : errors[field]) ??
    externalErrors?.[field] ??
    (markedFields?.includes(field) && !editedSinceLoad.has(field) ? MARKED_FIELD_ERROR : undefined);

  // <form action> React 19'da gönderimden sonra formu sıfırlar; doğrulama hatasında kullanıcının
  // yazdıkları kaybolmasın diye action elle çağrılır.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveBlocked) return;
    setEditedSinceSubmit(new Set());
    if (!isRevision) {
      draft.submit();
      return;
    }
    const formData = new FormData(event.currentTarget);
    setSubmittedRevisionVersion(revisionEditVersion);
    startTransition(() => formAction(formData));
  }

  function markDirty() {
    if (isRevision) {
      setRevisionDirty(true);
      setRevisionEditVersion((current) => current + 1);
      return;
    }
    draft.markEdited();
  }

  function markEdited(event: FormEvent<HTMLFormElement>) {
    markDirty();
    const field = (event.target as HTMLInputElement).name;
    if (field && !editedSinceSubmit.has(field)) {
      setEditedSinceSubmit((current) => new Set(current).add(field));
    }
    if (field && !editedSinceLoad.has(field)) {
      setEditedSinceLoad((current) => new Set(current).add(field));
    }
    onFieldsChange?.(readChecklistFields(new FormData(event.currentTarget)));
  }

  function toggleTechnology(code: string, checked: boolean) {
    setTechnologies((current) =>
      checked ? [...current, code] : current.filter((value) => value !== code),
    );
  }

  const technologyLimitReached = technologies.length >= MAX_TECHNOLOGIES;
  const technologiesError = errorFor("technologies");

  const form = (
    <form
      ref={isRevision ? undefined : draft.formRef}
      onSubmit={handleSubmit}
      onChange={markEdited}
      className="stack"
      style={{ maxWidth: "40rem" }}
      noValidate
    >
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {state.success && !dirty && !pending ? (
        <p role="status" className="muted">
          {isRevision
            ? "Değişiklikler kaydedildi. Yayına çıkması için incelemeye gönderin."
            : "Taslak kaydedildi."}
        </p>
      ) : null}
      {isRevision ? (
        savedRevision ? (
          <p className="muted">Güncelleme son kaydedildi: {formatDate(savedRevision.updated_at)}</p>
        ) : null
      ) : initial ? (
        <p className="muted">
          Son güncelleme: {formatDate(state.product?.updated_at ?? initial.updatedAt)}
        </p>
      ) : null}

      {isRevision ? (
        <>
          {/* Revizyonun sürümü (boş = açık revizyon yok); adlar revision-schemas.ts'te. */}
          <input
            type="hidden"
            name={REVISION_VERSION_FIELDS.productId}
            value={newProductId}
            readOnly
          />
          <input
            type="hidden"
            name={REVISION_VERSION_FIELDS.revisionUpdatedAt}
            value={savedRevision?.updated_at ?? ""}
            readOnly
          />
        </>
      ) : (
        <>
          <input
            type="hidden"
            name={DRAFT_VERSION_FIELDS.id}
            value={state.product?.id ?? newProductId}
            readOnly
          />
          <input
            type="hidden"
            name={DRAFT_VERSION_FIELDS.updatedAt}
            value={state.product?.updated_at ?? initial?.updatedAt ?? ""}
            readOnly
          />
        </>
      )}

      <LockedFields locked={isRevision ? locked : null}>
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

        {/* Biçim ve benzersizlik sunucuda denetlenir (AC-1.1.1-06); hata slug alanına döner.
          Yayındaki üründe salt okunur; sunucu gelen değeri zaten yok sayar (saveRevision). */}
        <TextField
          label="Sayfa adresi (slug)"
          name="slug"
          defaultValue={values?.slug ?? ""}
          maxLength={SLUG_LIMITS.max}
          error={errorFor("slug")}
          // Taslakta hiçbir prop eklenmez: undefined bir aria-describedby hata bağlantısını ezerdi.
          // Revizyonda not ve (varsa) hata birlikte okunur; TextField'ın hata bağlantısı ezilmez.
          {...(isRevision
            ? {
                readOnly: true,
                "aria-describedby": errorFor("slug")
                  ? "slug-error slug-readonly-hint"
                  : "slug-readonly-hint",
              }
            : {})}
        />
        {isRevision ? (
          <p id="slug-readonly-hint" className="muted">
            Yayındaki ürünün sayfa adresi değiştirilemez.
          </p>
        ) : null}

        <SelectField
          label="Kategori"
          name="category"
          defaultValue={values?.category ?? ""}
          options={options.categories}
          error={errorFor("category")}
        />
        <SelectField
          label="Platform"
          name="platform"
          defaultValue={values?.platform ?? ""}
          options={options.platforms}
          error={errorFor("platform")}
        />
        <SelectField
          label="Kaynak"
          name="source"
          defaultValue={values?.source ?? ""}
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
          defaultValue={values?.partner_id ?? ""}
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
            Teknoloji etiketleri (isteğe bağlı, en fazla {MAX_TECHNOLOGIES}) · {technologies.length}
            /{MAX_TECHNOLOGIES}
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

        {/* Yayındaki üründe olgunluk ayrı ve incelemesiz kaydedilir (PublishedMaturityControl). */}
        {isRevision ? null : (
          <MaturityField
            options={options.maturity_levels}
            value={maturity}
            onValueChange={(next) => {
              setMaturity(next);
              markDirty();
              // Düğmeyle temizleme form onChange'i tetiklemez; hata burada gizlenir.
              setEditedSinceSubmit((current) => new Set(current).add("maturity"));
            }}
            hasLiveEligibleLink={hasLiveEligibleLink}
            error={errorFor("maturity")}
          />
        )}

        {/* Uzunluk sınırı geniş (RFC 5321, Tech Lead onaylı); sayaç gösterilmez. Biçim sunucuda denetlenir. */}
        <div className="stack" style={{ gap: "0.25rem" }}>
          <TextField
            label="Destek e-postası (isteğe bağlı)"
            name="support_email"
            defaultValue={values?.support_email ?? ""}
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
      </LockedFields>

      {locked ? null : (
        <button
          type="submit"
          disabled={pending || saveBlocked}
          aria-describedby={saveBlocked ? "save-blocked-hint" : undefined}
        >
          {pending ? "Kaydediliyor…" : isRevision ? "Değişiklikleri kaydet" : "Taslak Kaydet"}
        </button>
      )}
      {saveBlocked ? (
        <p id="save-blocked-hint" className="muted">
          Görseller yüklenirken kaydedilemez. Yükleme bitince kaydedebilirsiniz.
        </p>
      ) : null}
      {!isRevision && draft.retryAvailable ? (
        <button type="button" disabled={saveBlocked} onClick={draft.retry}>
          Tekrar dene
        </button>
      ) : null}
    </form>
  );

  if (!isRevision || locked) return form;
  return (
    <>
      {form}
      <SubmitRevisionForm
        productId={newProductId}
        revision={savedRevision}
        unsavedChanges={dirty}
        action={revision.actions.submit}
      />
    </>
  );
}

/**
 * Revizyonda alanlar tek bir `<fieldset disabled>` içinde kilitlenir (incelemede). Taslak modunda
 * (`locked: null`) sarmalayıcı yoktur; DOM bugünküyle aynı kalır.
 */
function LockedFields({ locked, children }: { locked: boolean | null; children: ReactNode }) {
  if (locked === null) return <>{children}</>;
  return (
    <fieldset
      disabled={locked}
      className="stack"
      style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
    >
      {children}
    </fieldset>
  );
}

function SelectField({
  label,
  name,
  options,
  error,
  emptyLabel = "Seçin",
  defaultValue = "",
}: {
  label: string;
  name: string;
  options: SelectOption[];
  error?: string;
  emptyLabel?: string;
  defaultValue?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <select
        id={name}
        name={name}
        defaultValue={defaultValue}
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
