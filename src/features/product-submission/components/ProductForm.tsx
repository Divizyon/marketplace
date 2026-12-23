"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useEffectEvent,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { formatDate } from "@/shared/format";
import { MarkdownDescription } from "@/shared/product-detail/MarkdownDescription";
import { SPRINT_LIST_ERROR } from "@/shared/sprints/types";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import formStyles from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import layout from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
import { TextField } from "@/shared/ui/TextField";
import { categoryUnit, groupByUnit, requiresPlatform } from "@/shared/units/units";
import { checkDraftTarget, saveDraft } from "../actions";
import { useDraftRecovery } from "../draft_backup";
import { REVISION_VERSION_FIELDS } from "../revision-schemas";
import type { RevisionActionState, RevisionVersion } from "../revision-types";
import {
  DRAFT_VERSION_FIELDS,
  MAX_TECHNOLOGIES,
  PRODUCT_TEXT_LIMITS,
  SLUG_LIMITS,
  SPRINT_SOURCE,
  SUPPORT_EMAIL_MAX,
} from "../schemas";
import {
  CHECKLIST_MESSAGES,
  type ChecklistField,
  PARTNER_SOURCE,
  readChecklistFields,
  toChecklistFields,
} from "../submission-checklist";
import type {
  CategoryOption,
  DraftVersion,
  ProductDraft,
  ProductDraftField,
  ProductFieldErrors,
  ProductFormOptions,
  ProductPeriodView,
  SaveDraftState,
} from "../types";
import { isNetworkError, useDraftAutosave } from "../useDraftAutosave";
import { useUnsavedChangesGuard } from "../useUnsavedChangesGuard";
import { CountedField } from "./CountedField";
import { MaturityField } from "./MaturityField";
import styles from "./ProductForm.module.css";
import { SubmitRevisionForm } from "./SubmitRevisionForm";

/** İki modun ortak durumu: taslakta `product`, revizyonda `revision` ve `hasChanges` dolar. */
type FormActionState = SaveDraftState & RevisionActionState;
type FormAction = (prev: FormActionState, formData: FormData) => Promise<FormActionState>;

const INITIAL_STATE: FormActionState = {};

export const SAVE_REVISION_MESSAGES = {
  network: "Güncelleme kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.",
  unexpected: "Güncelleme şu an kaydedilemedi. Lütfen tekrar deneyin.",
} as const;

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
  /** Kayıtlı geçerli tanıtım videosu (T-157): Yeni Medya ve Animasyon'da "Yayında"yı açar. */
  hasValidVideo?: boolean;
  /** Salt okunur "Dönem" alanı (T-092); verilmezse alan çizilmez. */
  period?: ProductPeriodView;
} & (
  | {
      mode?: "draft";
      initial?: ProductFormInitial;
      draft_owner_id?: string;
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
      draft_owner_id?: never;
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
  hasValidVideo = false,
  period,
  initial,
  draft_owner_id,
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
  // Bağlantı kesikken ya da istek ağda düşerken revizyon kaydı fırlatmaz, formda anlaşılır hata
  // döner (AC-1.1.5-06); taslak kaydındaki yaklaşımın aynısı (useDraftAutosave).
  async function saveRevisionSafely(prev: FormActionState, formData: FormData) {
    if (!navigator.onLine) return { error: SAVE_REVISION_MESSAGES.network };
    try {
      return await (revision!.actions.save as FormAction)(prev, formData);
    } catch (error) {
      // Oturum düşünce sunucunun yönlendirmesi istemcide bu promise'i reddeder; Next'e bırakılır.
      unstable_rethrow(error);
      return {
        error: isNetworkError(error)
          ? SAVE_REVISION_MESSAGES.network
          : SAVE_REVISION_MESSAGES.unexpected,
      };
    }
  }
  // Mod bileşenin ömrü boyunca değişmez; action bu yüzden ilk render'da seçilir.
  const action = (isRevision ? saveRevisionSafely : saveDraft) as FormAction;
  const [revisionState, formAction, revisionPending] = useActionState(action, INITIAL_STATE);
  // Sürüm seçimi ya da yönlendirme beklerken otomatik kayıt çalışmaz (AC-1.6.1-05); `recovery`
  // bu kancadan sonra kurulduğundan değeri render sırasında eşitlenir.
  const [recoveryHold, setRecoveryHold] = useState(false);
  const draft = useDraftAutosave({
    save: saveDraft,
    automatic: true,
    saveBlocked: saveBlocked || recoveryHold,
    on_saved: save_draft_backup,
  });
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
  const [restored_values, set_restored_values] = useState<ProductDraft>();
  const [restore_key, set_restore_key] = useState(0);
  const values = restored_values ?? initial?.values;
  const [name, setName] = useState(values?.name ?? "");
  const [summary, setSummary] = useState(values?.summary ?? "");
  const [description, setDescription] = useState(values?.description ?? "");
  const [preview, setPreview] = useState(false);
  const [platforms, setPlatforms] = useState<string[]>(values?.platforms ?? []);
  // T-157: seçili kategorinin birimi Yazılım değilse Platform alanı görünmez ve zorunlu değildir;
  // kayıtlı platformlar gizli alanlarla gider, silinmez. Birimsiz kategori Yazılım sayılır.
  const [category, setCategory] = useState(values?.category ?? "");
  const unit = categoryUnit(options.categories, category);
  const showPlatforms = requiresPlatform(unit);
  const [technologies, setTechnologies] = useState<string[]>(values?.technologies ?? []);
  const [maturity, setMaturity] = useState(values?.maturity ?? "");
  // Kaynak "Partner projesi" ise partner zorunludur (kontrol listesiyle aynı kural); etiket buna göre.
  const [source, setSource] = useState(values?.source ?? "");
  const partnerRequired = source === PARTNER_SOURCE;
  // T-001: Sprint yalnız kaynak "Sprint case" iken görünür; kaynak değişince seçim temizlenir.
  const [sprint, setSprint] = useState(values?.sprint_id != null ? String(values.sprint_id) : "");
  function changeSource(next: string) {
    setSource(next);
    setSprint("");
  }
  // Çıkış uyarısı yalnızca düzenlemede (AC-1.1.2-07): son başarılı kayıttan sonra değişiklik var mı.
  const [revisionDirty, setRevisionDirty] = useState(false);
  const [revisionEditVersion, setRevisionEditVersion] = useState(0);
  const [submittedRevisionVersion, setSubmittedRevisionVersion] = useState(0);
  const recovery = useDraftRecovery({
    owner_id: draft_owner_id,
    initial_product_id: newProductId,
    initial,
    save_state: draft.state,
    dirty: draft.dirty,
    apply_values: apply_draft_values,
    reset_draft: draft.reset_draft,
    on_version: onSaved,
  });
  const recovery_blocked = Boolean(recovery.selection || recovery.continue_at);
  if (recoveryHold !== recovery_blocked) setRecoveryHold(recovery_blocked);
  const dirty = isRevision ? revisionDirty : draft.dirty || Boolean(recovery.selection);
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
  useUnsavedChangesGuard(Boolean(initial || draft_owner_id) && dirty);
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
    ((markedFields?.includes(field) ||
      (field === "platforms" && markedFields?.includes("platform"))) &&
    !editedSinceLoad.has(field)
      ? MARKED_FIELD_ERROR
      : undefined);

  function save_draft_backup(version: DraftVersion, unsaved: boolean, form: HTMLFormElement): void {
    recovery.reconcile_save(version, unsaved, form);
  }

  function apply_draft_values(next: ProductDraft) {
    set_restored_values(next);
    set_restore_key((current) => current + 1);
    setName(next.name ?? "");
    setSummary(next.summary ?? "");
    setDescription(next.description ?? "");
    setPlatforms(next.platforms);
    setCategory(next.category ?? "");
    setTechnologies(next.technologies);
    setMaturity(next.maturity ?? "");
    setSource(next.source ?? "");
    setSprint(next.sprint_id != null ? String(next.sprint_id) : "");
    onFieldsChange?.(toChecklistFields(next));
  }

  // <form action> React 19'da gönderimden sonra formu sıfırlar; doğrulama hatasında kullanıcının
  // yazdıkları kaybolmasın diye action elle çağrılır.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveBlocked || recovery_blocked) return;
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

  function mark_field_edited(field: string) {
    markDirty();
    if (field && !editedSinceSubmit.has(field)) {
      setEditedSinceSubmit((current) => new Set(current).add(field));
    }
    if (field && !editedSinceLoad.has(field)) {
      setEditedSinceLoad((current) => new Set(current).add(field));
    }
  }

  function record_draft_fields(data: FormData) {
    recovery.record_edit(data);
    onFieldsChange?.(readChecklistFields(data));
  }

  function markEdited(event: FormEvent<HTMLFormElement>) {
    const field = (event.target as HTMLInputElement).name;
    // Kırpma, özel yapıştırma ve seçim temizleme kontrollü alanın kendi değişiminde izlenir.
    if (!isRevision && ["name", "summary", "description", "maturity"].includes(field)) return;
    mark_field_edited(field);
    if (!isRevision) record_draft_fields(new FormData(event.currentTarget));
  }

  function edit_controlled_field(
    field: ProductDraftField,
    value: string,
    set_value: (value: string) => void,
  ) {
    set_value(value);
    if (isRevision) return;
    mark_field_edited(field);
    const form = draft.formRef.current;
    if (form) {
      const data = new FormData(form);
      data.set(field, value);
      record_draft_fields(data);
    }
  }

  function togglePlatform(code: string, checked: boolean) {
    setPlatforms((current) =>
      checked ? [...current, code] : current.filter((value) => value !== code),
    );
  }

  function toggleTechnology(code: string, checked: boolean) {
    setTechnologies((current) =>
      checked ? [...current, code] : current.filter((value) => value !== code),
    );
  }

  const platformsError = errorFor("platforms");
  const technologyLimitReached = technologies.length >= MAX_TECHNOLOGIES;
  const technologiesError = errorFor("technologies");

  const form = (
    <form
      ref={isRevision ? undefined : draft.formRef}
      onSubmit={handleSubmit}
      onChange={markEdited}
      className={formStyles.form}
      noValidate
    >
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {recovery.restored && !recovery.selection ? (
        <Notice tone="info" role="status" title="Kaydedilmemiş değişiklikleriniz geri yüklendi." />
      ) : null}
      {recovery.selection ? (
        <Notice tone="info" role="group" aria-label="Taslak sürümünü seçin">
          <p>
            Bu cihazdaki taslakla sunucudaki güncel sürüm farklı. Hangi sürümle devam etmek
            istersiniz?
          </p>
          <div className={formStyles.actions}>
            <Button variant="secondary" onClick={recovery.choose_local}>
              Bu cihazdaki sürüm
            </Button>
            <Button variant="secondary" onClick={recovery.choose_server}>
              Sunucudaki güncel sürüm
            </Button>
          </div>
        </Notice>
      ) : null}
      {recovery.orphan_backup ? (
        <Notice tone="info" role="group" aria-label="Kaydedilmemiş yedek">
          <p>
            Bu ürün artık düzenlenemiyor; kaydedilmemiş değişiklikleriniz bu cihazda saklanıyor.
          </p>
          <div className={formStyles.actions}>
            <Button variant="secondary" onClick={recovery.adopt_orphan}>
              Yeni forma aktar
            </Button>
            <Button variant="secondary" onClick={recovery.discard_orphan}>
              Yedeği sil
            </Button>
          </div>
        </Notice>
      ) : null}
      {recovery.continue_at ? (
        <Draft_address
          product_id={recovery.continue_at}
          verify={recovery.verify_continue}
          on_gone={recovery.drop_continue}
        />
      ) : null}
      {!isRevision && pending ? (
        <p role="status" className={formStyles.help}>
          Kaydediliyor…
        </p>
      ) : null}
      {state.success && !dirty && !pending ? (
        <Notice
          tone="success"
          role="status"
          title={
            isRevision
              ? "Değişiklikler kaydedildi. Yayına çıkması için incelemeye gönderin."
              : "Taslak kaydedildi."
          }
        />
      ) : null}
      {isRevision ? (
        savedRevision ? (
          <p className={formStyles.help}>
            Güncelleme son kaydedildi: {formatDate(savedRevision.updated_at)}
          </p>
        ) : null
      ) : initial ? (
        <p className={formStyles.help}>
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
            value={state.product?.id ?? recovery.product_id}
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

      <LockedFields
        key={restore_key}
        locked={isRevision ? locked : draft_owner_id ? recovery_blocked : null}
      >
        <div className={styles.card}>
          <h2 className={styles.card_title}>Temel bilgiler</h2>
          <CountedField
            label="Ad"
            name="name"
            value={name}
            onValueChange={(value) => edit_controlled_field("name", value, setName)}
            {...PRODUCT_TEXT_LIMITS.name}
            error={errorFor("name")}
          />
          <CountedField
            label="Özet"
            name="summary"
            value={summary}
            onValueChange={(value) => edit_controlled_field("summary", value, setSummary)}
            {...PRODUCT_TEXT_LIMITS.summary}
            error={errorFor("summary")}
          />

          <div className={layout.stack_tight}>
            <CountedField
              label="Açıklama"
              name="description"
              value={description}
              onValueChange={(value) => edit_controlled_field("description", value, setDescription)}
              {...PRODUCT_TEXT_LIMITS.description}
              error={errorFor("description")}
              multiline
              hidden={preview}
            />
            {preview ? (
              <div className={formStyles.field}>
                <span className={formStyles.label}>Açıklama önizlemesi</span>
                {/* Vitrinle aynı bileşen ve güvenli alt küme (docs/kararlar.md · B-17). */}
                <div data-testid="description-preview" className={styles.preview}>
                  {description.trim() ? (
                    <MarkdownDescription source={description} />
                  ) : (
                    <span className={layout.muted}>Açıklama boş.</span>
                  )}
                </div>
                {/* Alan önizlemede gizli olsa da hatası görünmeli. */}
                {errorFor("description") ? (
                  <p role="alert" className={formStyles.error}>
                    <WarningIcon size={16} />
                    <span>{errorFor("description")}</span>
                  </p>
                ) : null}
              </div>
            ) : null}
            <div>
              <Button variant="secondary" onClick={() => setPreview((p) => !p)}>
                {preview ? "Düzenlemeye dön" : "Önizle"}
              </Button>
            </div>
          </div>

          {/* Biçim ve benzersizlik sunucuda denetlenir (AC-1.1.1-06); hata slug alanına döner.
          Yayındaki üründe salt okunur; sunucu gelen değeri zaten yok sayar (saveRevision). */}
          <div className={layout.stack_tight}>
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
              <p id="slug-readonly-hint" className={formStyles.help}>
                Yayındaki ürünün sayfa adresi değiştirilemez.
              </p>
            ) : null}
          </div>
        </div>

        <div className={styles.card}>
          <h2 className={styles.card_title}>Sınıflandırma</h2>
          <SelectField
            label="Kategori"
            name="category"
            defaultValue={values?.category ?? ""}
            options={categoryChoices(options.categories, values?.category)}
            error={errorFor("category")}
            groupByUnit
            onChange={setCategory}
          />
          {/* T-001 · AC-1.1.1-01/02: Platform çoklu seçim, en az 1 zorunlu (yalnız Yazılım · T-157). */}
          {showPlatforms
            ? null
            : platforms.map((code) => (
                <input key={code} type="hidden" name="platforms" value={code} />
              ))}
          {showPlatforms ? (
            <fieldset
              id="platforms"
              className={formStyles.field}
              data-invalid={platformsError ? true : undefined}
              aria-describedby={platformsError ? "platforms-error" : undefined}
            >
              <legend>Platform (en az bir tane seçin)</legend>
              <div className={formStyles.options}>
                {options.platforms.map((p) => {
                  const checked = platforms.includes(p.value);
                  return (
                    <label key={p.value} className={formStyles.check}>
                      <input
                        type="checkbox"
                        name="platforms"
                        value={p.value}
                        checked={checked}
                        onChange={(e) => togglePlatform(p.value, e.target.checked)}
                      />
                      {p.label}
                    </label>
                  );
                })}
              </div>
              {platformsError ? (
                <p id="platforms-error" className={formStyles.error}>
                  <WarningIcon size={16} />
                  <span>{platformsError}</span>
                </p>
              ) : null}
            </fieldset>
          ) : null}
          <SelectField
            label="Kaynak"
            name="source"
            defaultValue={values?.source ?? ""}
            options={options.sources}
            error={errorFor("source")}
            onChange={changeSource}
          />

          {source === SPRINT_SOURCE ? (
            <SprintField
              sprints={options.sprints}
              value={sprint}
              onChange={setSprint}
              error={errorFor("sprint_id")}
            />
          ) : null}

          {period ? <PeriodField period={period} /> : null}

          <SelectField
            label={partnerRequired ? "Partner" : "Partner (isteğe bağlı)"}
            name="partner_id"
            defaultValue={values?.partner_id ?? ""}
            options={options.partners}
            error={errorFor("partner_id")}
            emptyLabel={partnerRequired ? "Seçin" : "Partner yok"}
            hint={partnerRequired ? CHECKLIST_MESSAGES.partnerMissing : undefined}
            ariaRequired={partnerRequired}
          />

          {/* fieldset'te aria-invalid desteklenmez (ARIA 1.2); hata aria-describedby ile okunur. */}
          <fieldset
            className={formStyles.field}
            data-invalid={technologiesError ? true : undefined}
            aria-describedby={technologiesError ? "technologies-error" : undefined}
          >
            <legend>
              Teknoloji etiketleri (isteğe bağlı, en fazla {MAX_TECHNOLOGIES}) ·{" "}
              {technologies.length}/{MAX_TECHNOLOGIES}
            </legend>
            <div className={formStyles.options}>
              {options.technologies.map((t) => {
                const checked = technologies.includes(t.value);
                return (
                  <label key={t.value} className={formStyles.check}>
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
            </div>
            {technologiesError ? (
              <p id="technologies-error" className={formStyles.error}>
                <WarningIcon size={16} />
                <span>{technologiesError}</span>
              </p>
            ) : null}
          </fieldset>
        </div>

        <div className={styles.card}>
          <h2 className={styles.card_title}>Olgunluk ve iletişim</h2>
          {/* Yayındaki üründe olgunluk ayrı ve incelemesiz kaydedilir (PublishedMaturityControl). */}
          {isRevision ? null : (
            <MaturityField
              options={options.maturity_levels}
              value={maturity}
              onValueChange={(value) => edit_controlled_field("maturity", value, setMaturity)}
              hasLiveEligibleLink={hasLiveEligibleLink}
              hasValidVideo={hasValidVideo}
              unit={unit}
              error={errorFor("maturity")}
            />
          )}

          {/* Uzunluk sınırı geniş (RFC 5321, Tech Lead onaylı); sayaç gösterilmez. Biçim sunucuda denetlenir. */}
          <div className={layout.stack_tight}>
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
            <p id="support_email-hint" className={formStyles.help}>
              Ekibin ortak iletişim adresi girilmeli, bu adres herkese açık görünecek.
            </p>
          </div>
        </div>
      </LockedFields>

      {/* Kaydet ikincildir: sayfanın ana eylemi "İncelemeye Gönder"dir (DESIGN.md · Buton). */}
      {/* Kilitliyken (yalnızca revizyonda) kaydet ve tekrar dene çizilmez. */}
      {locked ? null : (
        <div className={`${formStyles.actions} ${styles.action_bar}`}>
          <Button
            variant="secondary"
            type="submit"
            disabled={pending || saveBlocked || recovery_blocked}
            aria-describedby={saveBlocked ? "save-blocked-hint" : undefined}
          >
            {pending ? "Kaydediliyor…" : isRevision ? "Değişiklikleri kaydet" : "Taslak Kaydet"}
          </Button>
          {!isRevision && draft.retryAvailable ? (
            <Button
              variant="secondary"
              disabled={saveBlocked || recovery_blocked}
              onClick={draft.retry}
            >
              Tekrar dene
            </Button>
          ) : null}
        </div>
      )}
      {saveBlocked ? (
        <p id="save-blocked-hint" className={formStyles.help}>
          Görseller yüklenirken kaydedilemez. Yükleme bitince kaydedebilirsiniz.
        </p>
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

function Draft_address({
  product_id,
  verify,
  on_gone,
}: {
  product_id: string;
  verify: boolean;
  on_gone: () => void;
}) {
  const router = useRouter();
  const gone = useEffectEvent(on_gone);
  useEffect(() => {
    if (!verify) {
      router.replace(`/products/${product_id}`);
      return;
    }
    let current = true;
    checkDraftTarget(product_id)
      .catch(() => "unknown" as const)
      .then((target) => {
        if (!current) return;
        if (target === "gone") gone();
        else router.replace(`/products/${product_id}`);
      });
    return () => {
      current = false;
    };
  }, [product_id, verify, router]);
  return null;
}

/**
 * Revizyonda alanlar tek bir `<fieldset disabled>` içinde kilitlenir (incelemede). Taslak modunda
 * (`locked: null`) sarmalayıcı yoktur; DOM bugünküyle aynı kalır.
 */
function LockedFields({ locked, children }: { locked: boolean | null; children: ReactNode }) {
  if (locked === null) return <>{children}</>;
  return (
    <fieldset disabled={locked} className={styles.locked_fields}>
      {children}
    </fieldset>
  );
}

/**
 * Sprint (T-001 · divizyon-veri #189): başlamış sprintler (`shared/sprints`), aktif en üstte.
 * `name="sprint_id"`, `id="sprint"`. Taslakta isteğe bağlı; gönderimde zorunluluk DB'de (23514) ve
 * kontrol listesinde (T-013). Liste okunamazsa kayıtlı değer gizli alanla korunur: `p_sprint_id`
 * her kayıtta gider, boş giderse DB kayıtlı sprinti siler.
 */
function SprintField({
  sprints,
  value,
  onChange,
  error,
}: {
  sprints: ProductFormOptions["sprints"];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const errorId = "sprint_id-error";
  const hintId = "sprint_id-hint";
  const hint =
    sprints === null ? SPRINT_LIST_ERROR : sprints.length === 0 ? SPRINT_LIST_EMPTY : null;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ");
  return (
    <div className={formStyles.field}>
      <label htmlFor="sprint">Sprint</label>
      {sprints === null ? (
        <>
          <select id="sprint" disabled aria-describedby={describedBy || undefined}>
            <option value="">{SPRINT_EMPTY_OPTION}</option>
          </select>
          <input type="hidden" name="sprint_id" value={value} />
        </>
      ) : (
        <select
          id="sprint"
          name="sprint_id"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
        >
          <option value="">{SPRINT_EMPTY_OPTION}</option>
          {sprints.map((s) => (
            <option key={s.id} value={String(s.id)}>
              {s.label}
            </option>
          ))}
        </select>
      )}
      {hint ? (
        <p id={hintId} className={formStyles.help}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={formStyles.error}>
          <WarningIcon size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

/**
 * Dönem (T-092 · US-6.3.1 · AC-6.3.1-01/02): salt okunur; `name` yok, formla gönderilmez. Ekip
 * dönemi seçemez: kayıtta oluşturulma tarihine denk gelen dönem atanır, sonra yalnızca Program
 * Ekibi değiştirir (AC-6.3.1-03). Değer ve açıklama `periodText`'ten gelir.
 */
function PeriodField({ period }: { period: ProductPeriodView }) {
  const { value, hint } = periodText(period);
  return (
    <div className={formStyles.field}>
      <label htmlFor="period">Dönem</label>
      <input id="period" type="text" value={value} readOnly aria-describedby="period-hint" />
      <p id="period-hint" className={formStyles.help}>
        {hint}
      </p>
    </div>
  );
}

export const PERIOD_TEXT = {
  unassigned: "Atanmadı",
  newHint: "Dönem, ürün ilk kaydedildiğinde oluşturulma tarihine göre otomatik atanır.",
  newNoCurrentHint:
    "Bugüne denk gelen tanımlı dönem yok. Ürün dönemsiz kaydedilir; dönemini Program Ekibi atar.",
  assignedHint: "Dönem oluşturulma tarihine göre atandı; yalnızca Program Ekibi değiştirebilir.",
  unassignedHint:
    "Oluşturulma tarihine denk gelen dönem yok. Dönemi Program Ekibi atar; ekip değiştiremez.",
  error: "Dönem bilgisi şu an okunamadı.",
} as const;

function periodText(period: ProductPeriodView): { value: string; hint: string } {
  switch (period.kind) {
    case "new":
      return period.current
        ? { value: period.current, hint: PERIOD_TEXT.newHint }
        : { value: PERIOD_TEXT.unassigned, hint: PERIOD_TEXT.newNoCurrentHint };
    case "assigned":
      return { value: period.name, hint: PERIOD_TEXT.assignedHint };
    case "unassigned":
      return { value: PERIOD_TEXT.unassigned, hint: PERIOD_TEXT.unassignedHint };
    case "error":
      return { value: "", hint: PERIOD_TEXT.error };
  }
}

const SPRINT_EMPTY_OPTION = "Sprint seçin";
const SPRINT_LIST_EMPTY = "Başlamış sprint yok.";

/**
 * Kategori seçenekleri (T-145): yalnız aktif kategoriler; üründe kayıtlı pasif kategori değerini
 * korumak için listede kalır (yeni seçimde görünmez).
 */
export function categoryChoices(
  categories: readonly CategoryOption[],
  current: string | null | undefined,
): CategoryOption[] {
  return categories.filter((c) => c.isActive !== false || c.value === current);
}

function OptionList({ options, grouped }: { options: CategoryOption[]; grouped: boolean }) {
  const groups = grouped
    ? groupByUnit(options.map((o) => ({ ...o, unit: o.unit ?? null })))
    : [{ unit: null, label: null, items: options }];
  return groups.map((group) => {
    const items = group.items.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ));
    return group.label ? (
      <optgroup key={group.label} label={group.label}>
        {items}
      </optgroup>
    ) : (
      items
    );
  });
}

function SelectField({
  label,
  name,
  options,
  error,
  emptyLabel = "Seçin",
  defaultValue = "",
  hint,
  ariaRequired = false,
  onChange,
  groupByUnit: grouped = false,
}: {
  label: string;
  name: string;
  options: CategoryOption[];
  /** Seçenekler birim başlıklarıyla (`optgroup`) gruplanır (T-145, kategori). */
  groupByUnit?: boolean;
  error?: string;
  emptyLabel?: string;
  defaultValue?: string;
  /** Alanın altında gösterilen ve alana bağlanan açıklama. */
  hint?: string;
  /**
   * Koşullu zorunluluk yalnızca bildirilir: HTML `required` eksik taslağın kaydını engellerdi.
   */
  ariaRequired?: boolean;
  onChange?: (value: string) => void;
}) {
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ");
  return (
    <div className={formStyles.field}>
      <label htmlFor={name}>{label}</label>
      <select
        id={name}
        name={name}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-required={ariaRequired ? true : undefined}
        aria-describedby={describedBy || undefined}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      >
        <option value="">{emptyLabel}</option>
        <OptionList options={options} grouped={grouped} />
      </select>
      {hint ? (
        <p id={hintId} className={formStyles.help}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={formStyles.error}>
          <WarningIcon size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
