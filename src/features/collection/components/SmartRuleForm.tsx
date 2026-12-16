"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import ui from "@/shared/ui/layout.module.css";
import { is_network_error } from "../network";
import { preview_rule, save_rule } from "../smart-actions";
import {
  EMPTY_RULE,
  parse_rule,
  RULE_FILTER_LABELS,
  RULE_FILTERS,
  RULE_SAVE_FAILED,
  RULE_SORT_LABELS,
  same_rule,
  type RuleOptions,
  type RulePreview,
  type RuleValues,
  type SmartContents,
} from "../smart-rules";
import { COLLECTION_LOAD_FAILED, COLLECTION_NETWORK_ERROR, type SourceOption } from "../types";
import { CollectionProductThumb } from "./CollectionProductThumb";
import styles from "./SmartRuleForm.module.css";

/** Seçimler değişince önizlemenin istendiği bekleme süresi (ms). */
export const RULE_PREVIEW_DELAY_MS = 400;

const SORT_OPTIONS: readonly SourceOption[] = Object.entries(RULE_SORT_LABELS).map(
  ([value, label]) => ({ value, label }),
);

type Props = {
  collection_id: string;
  /** Kayıtlı kural; henüz tanımlanmadıysa `null`. */
  initial_rule: RuleValues | null;
  options: RuleOptions;
  onSaved: (contents: SmartContents) => void;
};

/**
 * Akıllı koleksiyonun kuralı (T-126 · AC-8.1.2-01, -02): yedi filtre VE ile birleşir. Seçim değiştikçe
 * eşleşen ürün sayısı ve ilk ürünler sunucudan gelir; kural "Kuralı kaydet" ile yazılır.
 */
export function SmartRuleForm({ collection_id, initial_rule, options, onSaved }: Props) {
  const [values, setValues] = useState(initial_rule ?? EMPTY_RULE);
  const [saved, setSaved] = useState(initial_rule);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [just_saved, setJustSaved] = useState(false);
  const [pending, startSave] = useTransition();

  const baseline = saved ?? EMPTY_RULE;
  const dirty = !same_rule(values, baseline);
  const preview = useRulePreview(values);

  // Sekme kapatma ve yenileme. Koleksiyon formunun çıkış koruması geçmişe girdi eklediği için
  // aynı sayfada ikinci kez kullanılmaz.
  useEffect(() => {
    if (!dirty || stale) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, stale]);

  function update(field: keyof RuleValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setJustSaved(false);
    setError(null);
  }

  function handle_submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setJustSaved(false);
    const parsed = parse_rule(values);
    if (!parsed.ok) return setError(parsed.error);
    setError(null);
    startSave(async () => {
      try {
        const result = await save_rule(collection_id, values, saved);
        if (!result.ok) {
          setError(result.error);
          setStale(result.stale === true);
          return;
        }
        setSaved(values);
        setJustSaved(true);
        onSaved(result.contents);
      } catch (failure) {
        setError(is_network_error(failure) ? COLLECTION_NETWORK_ERROR : RULE_SAVE_FAILED);
      }
    });
  }

  return (
    <section className={ui.stack} aria-labelledby="smart-rule-title">
      <h2 id="smart-rule-title">Kural</h2>
      <p className={ui.muted}>
        Ürün, seçtiğin filtrelerin hepsine uyarsa koleksiyona kendiliğinden girer; uymazsa çıkar.
      </p>
      <form
        onSubmit={handle_submit}
        noValidate
        className={form.form}
        aria-label="Koleksiyon kuralı"
      >
        {stale ? (
          <Notice tone="error" title={error}>
            <div className={styles.stale}>
              <Button variant="secondary" onClick={() => window.location.reload()}>
                Güncel kuralı yükle
              </Button>
            </div>
          </Notice>
        ) : error ? (
          <ErrorMessage message={error} />
        ) : null}
        {just_saved ? <Notice tone="success" role="status" title="Kural kaydedildi." /> : null}

        <div className={form.pair}>
          {RULE_FILTERS.map((field) => (
            <RuleSelect
              key={field}
              name={field}
              label={RULE_FILTER_LABELS[field]}
              options={options[field]}
              empty_label="Fark etmez"
              value={values[field]}
              disabled={pending}
              onChange={(value) => update(field, value)}
            />
          ))}
          <RuleSelect
            name="sort_by"
            label="Sıralama"
            options={SORT_OPTIONS}
            value={values.sort_by}
            disabled={pending}
            onChange={(value) => update("sort_by", value)}
          />
        </div>

        <PreviewBox state={preview} />

        <div className={form.actions}>
          <Button type="submit" disabled={pending || !dirty || stale}>
            {pending ? "Kaydediliyor…" : "Kuralı kaydet"}
          </Button>
          <Button
            variant="text"
            disabled={pending || !dirty || stale}
            onClick={() => {
              setValues(baseline);
              setError(null);
            }}
          >
            Vazgeç
          </Button>
        </div>
      </form>
    </section>
  );
}

type PreviewState =
  | { status: "empty" }
  | { status: "loading" }
  | { status: "failed"; error: string }
  | { status: "ready"; preview: RulePreview };

/** Sonuç yalnızca istendiği seçimler ekrandayken geçerlidir; geç gelen eski yanıt gösterilmez. */
function useRulePreview(values: RuleValues): PreviewState {
  const [result, setResult] = useState<{ values: RuleValues; state: PreviewState } | null>(null);
  const valid = parse_rule(values).ok;

  useEffect(() => {
    if (!valid) return;
    let current = true;
    const timer = setTimeout(async () => {
      let state: PreviewState;
      try {
        const found = await preview_rule(values);
        state = found.ok
          ? { status: "ready", preview: found.data }
          : { status: "failed", error: found.error };
      } catch (failure) {
        state = {
          status: "failed",
          error: is_network_error(failure) ? COLLECTION_NETWORK_ERROR : COLLECTION_LOAD_FAILED,
        };
      }
      if (current) setResult({ values, state });
    }, RULE_PREVIEW_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [values, valid]);

  if (!valid) return { status: "empty" };
  return result?.values === values ? result.state : { status: "loading" };
}

function PreviewBox({ state }: { state: PreviewState }) {
  if (state.status === "failed") return <ErrorMessage message={state.error} />;
  return (
    <div className={styles.preview} aria-busy={state.status === "loading" || undefined}>
      <p role="status" className={styles.count}>
        {state.status === "empty"
          ? "Önizleme için en az bir filtre seç."
          : state.status === "loading"
            ? "Eşleşen ürünler sayılıyor…"
            : state.preview.total === 0
              ? "Bu kurala uyan ürün yok. Filtrelerden birini kaldırmayı dene."
              : `${state.preview.total} ürün eşleşiyor`}
      </p>
      {state.status === "ready" && state.preview.items.length > 0 ? (
        <>
          <ul className={styles.items} aria-label="Eşleşen ilk ürünler">
            {state.preview.items.map((product) => (
              <li key={product.id} className={styles.item}>
                <CollectionProductThumb name={product.name} coverUrl={product.cover_url} />
                <span className={styles.name}>{product.name}</span>
              </li>
            ))}
          </ul>
          <p className={form.help}>
            {state.preview.total > state.preview.items.length
              ? `İlk ${state.preview.items.length} ürün gösteriliyor. `
              : ""}
            Sabitlediğin ve hariç tuttuğun ürünler bu sayıya yansımaz.
          </p>
        </>
      ) : null}
    </div>
  );
}

function RuleSelect({
  name,
  label,
  options,
  empty_label,
  value,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  options: readonly SourceOption[];
  /** Verilmezse boş seçenek yoktur (sıralama). */
  empty_label?: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = `rule-${name}`;
  // Kayıtlı değer artık listede yoksa seçim boş görünmesin.
  const missing = value !== "" && !options.some((option) => option.value === value);
  return (
    <div className={form.field}>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        name={name}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {empty_label ? <option value="">{empty_label}</option> : null}
        {missing ? <option value={value}>Kayıtlı seçim (artık listede yok)</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
