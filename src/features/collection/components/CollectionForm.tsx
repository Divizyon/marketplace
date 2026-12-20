"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Button, buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { WarningIcon } from "@/shared/ui/icons";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import { check_same_title, create_collection, update_collection } from "../actions";
import { COLLECTION_AREAS, COLLECTION_AREA_LABELS } from "../area";
import { COLLECTION_COLOR_THEMES, COLOR_THEME_LABELS } from "../color-theme";
import { COLLECTION_COVER_RULE, WITH_COVER_FIELD } from "../cover-rules";
import { is_network_error } from "../network";
import { COLLECTIONS_PATH, COVER_FAILED_PARAM } from "../paths";
import { validate_collection } from "../schemas";
import {
  COLLECTION_KIND_HELP,
  COLLECTION_KIND_LABELS,
  COLLECTION_KINDS,
  COLLECTION_LIMITS,
  COLLECTION_NETWORK_ERROR,
  COLLECTION_SAVE_FAILED,
  COLLECTION_SAVED,
  COLLECTION_STALE_HELP,
  INITIAL_COLLECTION_FORM_STATE,
  type CollectionField,
  type CollectionFieldErrors,
  type CollectionFormState,
  type CollectionFormValues,
  type SourceOption,
} from "../types";
import { useUnsavedChangesGuard } from "../useUnsavedChangesGuard";
import { SAME_TITLE_WARNING } from "../warnings";
import { CollectionCountedField } from "./CollectionCountedField";
import { send_collection_cover, type SendCollectionCover } from "./CollectionCoverField";
import { CollectionCoverPicker, cover_draft_error, type CoverDraft } from "./CollectionCoverPicker";
import { CollectionStoryField } from "./CollectionStoryField";
import styles from "./CollectionForm.module.css";
import { useCollectionVersion } from "./CollectionVersion";

const EMPTY_VALUES: CollectionFormValues = {
  title: "",
  description: "",
  story_markdown: "",
  color_theme: "",
  area: "",
  kind: "",
  sprint_id: "",
  period_id: "",
};
const FIELD_ORDER: readonly CollectionField[] = [
  "title",
  "description",
  "story_markdown",
  "color_theme",
  "area",
  "kind",
  "sprint_id",
  "period_id",
];

/** Sayfa yeniden yüklenerek gidilir: sunucu yönlendirmesiyle aynı sonuç, düzenleme ekranı taze okunur. */
function go_to(href: string) {
  window.location.assign(href);
}

/** Yazmaya ara verildikten sonra aynı başlık kontrolünün çalıştığı süre (ms). */
export const TITLE_CHECK_DELAY_MS = 500;

type Props = {
  sprints: readonly SourceOption[];
  periods: readonly SourceOption[];
} & (
  | {
      mode: "create";
      /** İstek anında üretilen form anahtarı; tekrar gönderimde ikinci kayıt açılmaz. */
      form_key: string;
      /** Testte değiştirilir. */
      send_cover?: SendCollectionCover;
      /** Kapak yüklendikten sonra düzenleme ekranına geçiş; testte değiştirilir. */
      navigate?: (href: string) => void;
    }
  | {
      mode: "edit";
      collection_id: string;
      updated_at: string;
      initial_values: CollectionFormValues;
    }
);

function errors_of(values: CollectionFormValues): CollectionFieldErrors {
  const result = validate_collection(values);
  return result.ok ? {} : result.fieldErrors;
}

function same_values(a: CollectionFormValues, b: CollectionFormValues): boolean {
  return FIELD_ORDER.every((field) => a[field] === b[field]);
}

/**
 * Action'ı istemcide güvenle çağırır: çevrimdışıyken istek gönderilmez, ağ hatası form üstünde
 * mesaj olur; girilenler korunur (AC-8.1.1-04). `redirect` Next'e bırakılır.
 */
function safely(action: typeof create_collection): typeof create_collection {
  return async (prev, form_data) => {
    if (!navigator.onLine) return { error: COLLECTION_NETWORK_ERROR };
    try {
      return await action(prev, form_data);
    } catch (error) {
      unstable_rethrow(error);
      return { error: is_network_error(error) ? COLLECTION_NETWORK_ERROR : COLLECTION_SAVE_FAILED };
    }
  };
}
const create_safely = safely(create_collection);
const update_safely = safely(update_collection);

/**
 * Koleksiyon formu (T-125 · AC-8.1.1-01, -04): oluşturma ve düzenleme aynı alanları kullanır.
 * - Tür yalnızca oluştururken seçilir; sprint ya da dönem sonradan değiştirilebilir.
 * - Aynı başlık uyarıdır, kaydı engellemez; yazmaya ara verince sunucuda kontrol edilir.
 * - Kaydedilmemiş değişiklikle sayfadan çıkarken uyarı gösterilir.
 * - Gönderim `action` yerine `onSubmit` iledir: React, action bitince formu sıfırlar ve hata
 *   dönüşünde seçim alanları ekranda boşalırdı.
 */
export function CollectionForm(props: Props) {
  const { mode, sprints, periods } = props;
  const editing = mode === "edit";
  const key = editing ? props.collection_id : props.form_key;
  const initial_values = editing ? props.initial_values : EMPTY_VALUES;

  const [state, submit, pending] = useActionState<CollectionFormState, FormData>(
    editing ? update_safely : create_safely,
    INITIAL_COLLECTION_FORM_STATE,
  );
  const [values, setValues] = useState(initial_values);
  const [saved, setSaved] = useState(initial_values);
  const [version, set_version] = useCollectionVersion(editing ? props.updated_at : "");
  const [attempted, setAttempted] = useState(false);
  const [edited_since_submit, setEditedSinceSubmit] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [cover, set_cover] = useState<CoverDraft | null>(null);
  const [cover_error, set_cover_error] = useState<string | null>(null);
  const [cover_progress, set_cover_progress] = useState<number | null>(null);
  const [destination, set_destination] = useState<string | null>(null);
  const leaving = destination !== null;
  const [seen_state, setSeenState] = useState(state);

  // Yeni kayıt sonucu: kayıtlı değerler ilerler (render sırasında, bir kez).
  if (seen_state !== state) {
    setSeenState(state);
    if (state.success && state.values) setSaved(state.values);
  }
  // Sürüm ekranın ortak sürümüdür (CollectionVersion); üst bileşen render sırasında güncellenemez.
  useEffect(() => {
    if (state.updated_at) set_version(state.updated_at);
  }, [state, set_version]);

  const dirty = !same_values(values, saved) || cover !== null;
  useUnsavedChangesGuard(dirty && !reloading && !leaving);

  // Kapakla oluşturma (AC-8.1.1-01): koleksiyon oluştu, kapak aynı yükleme yolundan gönderilir.
  // Yükleme düşse de koleksiyon kayıtlıdır; düzenleme ekranında uyarı çıkar, kapak orada eklenir.
  const created = state.created;
  const send_cover = editing ? undefined : (props.send_cover ?? send_collection_cover);
  const navigate = editing ? undefined : (props.navigate ?? go_to);
  // Yükleme her koleksiyon için bir kez başlar (geliştirmede effect iki kez çalışır); iptal
  // edilmez: sayfadan çıkılsa da koleksiyon kayıtlıdır, kapak düzenleme ekranında görünür.
  const cover_started = useRef<string | null>(null);
  useEffect(() => {
    if (!created || !send_cover || !navigate || !cover?.area) return;
    if (cover_started.current === created.id) return;
    cover_started.current = created.id;
    const handle = send_cover({
      collection_id: created.id,
      version: created.updated_at,
      file: cover.file,
      crop: cover.area,
      on_progress: set_cover_progress,
    });
    void handle.promise.then((result) => {
      const separator = created.href.includes("?") ? "&" : "?";
      set_destination(
        result.ok ? created.href : `${created.href}${separator}${COVER_FAILED_PARAM}=1`,
      );
    });
  }, [created, send_cover, navigate, cover]);
  // Koruma kalktıktan sonra gidilir: aynı anda gidilirse beforeunload uyarısı gezinmeyi bekletir.
  useEffect(() => {
    if (destination && navigate) navigate(destination);
  }, [destination, navigate]);
  const uploading = cover_progress !== null || (created !== undefined && cover !== null);
  // Koruma kalktıktan sonra yenilenir; uyarı penceresi çıkmaz.
  useEffect(() => {
    if (reloading) window.location.reload();
  }, [reloading]);

  const same_title = useSameTitle(values.title, saved.title, editing ? key : null);
  const errors: CollectionFieldErrors = {
    ...(edited_since_submit ? {} : state.fieldErrors),
    ...(attempted ? errors_of(values) : {}),
  };

  function update(field: CollectionField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setEditedSinceSubmit(true);
  }

  function handle_submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || uploading) return;
    setAttempted(true);
    setEditedSinceSubmit(false);
    const found = errors_of(values);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) {
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    // Seçilen kapağın alanı kurala uymalı; görsel henüz okunmadıysa alan yoktur.
    const cover_problem = cover
      ? (cover_draft_error(cover) ?? (cover.area ? null : COLLECTION_COVER_RULE.messages.missing))
      : null;
    set_cover_error(cover_problem);
    if (cover_problem) return;
    const form_data = new FormData();
    form_data.set("key", key);
    form_data.set("updated_at", version);
    for (const field of FIELD_ORDER) form_data.set(field, values[field]);
    if (!editing && cover) form_data.set(WITH_COVER_FIELD, "1");
    startTransition(() => submit(form_data));
  }

  function reset() {
    setValues(saved);
    setAttempted(false);
    setEditedSinceSubmit(true);
  }

  return (
    <form
      onSubmit={handle_submit}
      noValidate
      className={form.form}
      aria-label="Koleksiyon bilgileri"
    >
      {state.stale ? (
        <Notice tone="error" title={state.error}>
          <div className={styles.stale}>
            <p>{COLLECTION_STALE_HELP}</p>
            <Button variant="secondary" onClick={() => setReloading(true)}>
              Güncel hali yükle
            </Button>
          </div>
        </Notice>
      ) : state.error ? (
        <ErrorMessage message={state.error} />
      ) : null}
      {state.success && !dirty && !pending ? (
        <Notice tone="success" role="status" title={COLLECTION_SAVED} />
      ) : null}

      <div className={styles.title_group}>
        <CollectionCountedField
          label="Başlık"
          name="title"
          value={values.title}
          onValueChange={(value) => update("title", value)}
          min={COLLECTION_LIMITS.title_min}
          max={COLLECTION_LIMITS.title_max}
          required
          error={errors.title}
        />
        {same_title ? <Notice tone="info" role="status" title={SAME_TITLE_WARNING} /> : null}
      </div>
      <CollectionCountedField
        label="Kısa açıklama"
        name="description"
        value={values.description}
        onValueChange={(value) => update("description", value)}
        max={COLLECTION_LIMITS.description_max}
        multiline
        error={errors.description}
      />
      <CollectionStoryField
        value={values.story_markdown}
        onValueChange={(value) => update("story_markdown", value)}
        error={errors.story_markdown}
      />

      {editing ? null : (
        <CollectionCoverPicker
          on_change={(next) => {
            set_cover(next);
            set_cover_error(null);
          }}
          disabled={pending || uploading}
          error={cover_error}
        />
      )}

      <fieldset
        className={form.field}
        role="radiogroup"
        aria-invalid={errors.color_theme ? true : undefined}
        aria-describedby={errors.color_theme ? "color-theme-error" : "color-theme-help"}
      >
        <legend>Renk teması</legend>
        {(["", ...COLLECTION_COLOR_THEMES] as const).map((theme) => (
          <label key={theme} className={form.check}>
            <input
              type="radio"
              name="color_theme"
              value={theme}
              checked={values.color_theme === theme}
              onChange={() => update("color_theme", theme)}
            />
            {COLOR_THEME_LABELS[theme]}
          </label>
        ))}
        <p id="color-theme-help" className={form.help}>
          Açık ya da Koyu seçersen koleksiyonun kartı ve sayfasının giriş bölümü herkese bu temayla
          görünür.
        </p>
        <FieldError id="color-theme-error" message={errors.color_theme} />
      </fieldset>

      <fieldset
        className={form.field}
        role="radiogroup"
        aria-invalid={errors.area ? true : undefined}
        aria-describedby={errors.area ? "area-error" : "area-help"}
      >
        <legend>Alan</legend>
        {(["", ...COLLECTION_AREAS] as const).map((area) => (
          <label key={area} className={form.check}>
            <input
              type="radio"
              name="area"
              value={area}
              checked={values.area === area}
              onChange={() => update("area", area)}
            />
            {COLLECTION_AREA_LABELS[area]}
          </label>
        ))}
        <p id="area-help" className={form.help}>
          Alan seçersen koleksiyon yayındayken vitrinin üst satırında, Editörün seçtiklerinin
          yanındaki kartta o alanın koleksiyonu olarak sırayla gösterilir.
        </p>
        <FieldError id="area-error" message={errors.area} />
      </fieldset>

      {editing ? null : (
        <fieldset
          className={form.field}
          role="radiogroup"
          aria-required="true"
          aria-invalid={errors.kind ? true : undefined}
          aria-describedby={errors.kind ? "kind-error" : undefined}
        >
          <legend>
            Tür<span aria-hidden="true"> *</span>
          </legend>
          {COLLECTION_KINDS.map((kind) => (
            <div key={kind} className={styles.kind}>
              <label className={form.check}>
                <input
                  type="radio"
                  name="kind"
                  value={kind}
                  checked={values.kind === kind}
                  onChange={() => update("kind", kind)}
                  aria-describedby={`kind-${kind}-help`}
                />
                {COLLECTION_KIND_LABELS[kind]}
              </label>
              <span id={`kind-${kind}-help`} className={styles.kind_help}>
                {COLLECTION_KIND_HELP[kind]}
              </span>
            </div>
          ))}
          <p className={form.help}>Türü oluşturduktan sonra değiştiremezsin.</p>
          <FieldError id="kind-error" message={errors.kind} />
        </fieldset>
      )}

      {values.kind === "sprint" ? (
        <SourceField
          label="Sprint"
          name="sprint_id"
          empty_label="Sprint seç"
          options={sprints}
          value={values.sprint_id}
          onChange={(value) => update("sprint_id", value)}
          error={errors.sprint_id}
        />
      ) : null}
      {values.kind === "period" ? (
        <SourceField
          label="Dönem"
          name="period_id"
          empty_label="Dönem seç"
          options={periods}
          value={values.period_id}
          onChange={(value) => update("period_id", value)}
          error={errors.period_id}
        />
      ) : null}

      <div className={form.actions}>
        {editing ? (
          <>
            <Button type="submit" disabled={pending || !dirty}>
              {pending ? "Kaydediliyor…" : "Kaydet"}
            </Button>
            <Button variant="text" disabled={pending || !dirty} onClick={reset}>
              Vazgeç
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" disabled={pending || uploading}>
              {uploading
                ? `Kapak yükleniyor… %${Math.round((cover_progress ?? 0) * 100)}`
                : pending
                  ? "Oluşturuluyor…"
                  : "Koleksiyon oluştur"}
            </Button>
            <Link href={COLLECTIONS_PATH} className={buttonClass({ variant: "text" })}>
              Vazgeç
            </Link>
          </>
        )}
      </div>
    </form>
  );
}

/**
 * Aynı başlıkta başka koleksiyon var mı? Kayıtlı başlık yeniden sorulmaz; sonuç yalnızca sorulan
 * başlık ekrandayken geçerlidir. Kontrol hata verirse uyarı çıkmaz: kaydı engellemez.
 */
function useSameTitle(title: string, saved_title: string, except_id: string | null): boolean {
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const needed = title !== saved_title && title.trim().length >= COLLECTION_LIMITS.title_min;

  useEffect(() => {
    if (!needed) return;
    let current = true;
    const timer = setTimeout(() => {
      check_same_title(title, except_id).then(
        (same) => {
          if (current) setDuplicate(same ? title : null);
        },
        () => {},
      );
    }, TITLE_CHECK_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [needed, title, except_id]);

  return needed && duplicate === title;
}

function SourceField({
  label,
  name,
  empty_label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  name: "sprint_id" | "period_id";
  empty_label: string;
  options: readonly SourceOption[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const error_id = `${name}-error`;
  // Kayıtlı sprint ya da dönem artık listede yoksa seçim boş görünmesin.
  const missing = value !== "" && !options.some((option) => option.value === value);
  return (
    <div className={form.field}>
      <label htmlFor={name}>
        {label}
        <span aria-hidden="true"> *</span>
      </label>
      <select
        id={name}
        name={name}
        value={value}
        required
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? error_id : `${name}-help`}
      >
        <option value="">{empty_label}</option>
        {missing ? <option value={value}>Kayıtlı seçim (artık listede yok)</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <FieldError id={error_id} message={error} />
      ) : (
        <p id={`${name}-help`} className={form.help}>
          {options.length === 0
            ? "Seçilebilecek kayıt yok."
            : "Sonradan yayımlanan ürünler de kendiliğinden eklenir."}
        </p>
      )}
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className={form.error}>
      <WarningIcon size={16} />
      <span>{message}</span>
    </p>
  );
}
