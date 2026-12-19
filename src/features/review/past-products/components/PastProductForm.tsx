"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { PRODUCT_TEXT_LIMITS, SLUG_LIMITS } from "@/shared/product-rules/fields";
import { Button, buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import { TextField } from "@/shared/ui/TextField";
import { groupByUnit, requiresPlatform } from "@/shared/units/units";
import form from "@/shared/ui/form.module.css";
import ui from "@/shared/ui/layout.module.css";
import { evaluatePastProductPublishChecklist } from "../checklist";
import type {
  PastProductFormAction,
  PastProductFormOptions,
  PastProductFormState,
  PastProductInput,
  SimilarProductMatch,
} from "../types";
import { PastProductChecklist } from "./PastProductChecklist";
import { SimilarProductWarning } from "./SimilarProductWarning";

const INITIAL: PastProductFormState = {};

/**
 * Geçmiş Dönem Ürünü Ekle formu (T-086 · US-6.1.1).
 * Taslakta yalnız ad zorunlu; yayımlamada ad, özet, açıklama (300 alt sınırı yok), kategori,
 * platform (tek seçim), kaynak, sayfa adresi, dönem ve ekip zorunlu. Platform yalnız kategorinin
 * birimi Yazılım ise görünür ve zorunludur (T-157); gizliyken kayıtlı değer gizli alanla korunur.
 */
export function PastProductForm({
  options,
  action,
  checkSimilar,
  mode = "create",
  initial,
}: {
  options: PastProductFormOptions;
  action: PastProductFormAction;
  checkSimilar?: (name: string) => Promise<SimilarProductMatch[]>;
  mode?: "create" | "edit";
  initial?: PastProductInput;
}) {
  const [state, submit, pending] = useActionState(action, INITIAL);
  const [similar, setSimilar] = useState<SimilarProductMatch[]>([]);
  const [, startSimilarCheck] = useTransition();

  const seed = state.values ?? initial;
  const [name, setName] = useState(seed?.name ?? "");
  const [summary, setSummary] = useState(seed?.summary ?? "");
  const [description, setDescription] = useState(seed?.description ?? "");
  const [category, setCategory] = useState(seed?.category ?? "");
  const [platform, setPlatform] = useState(seed?.platform ?? "");
  const [source, setSource] = useState(seed?.source ?? "");
  const [slug, setSlug] = useState(seed?.slug ?? "");
  const [sprintId, setSprintId] = useState(seed?.sprint_id ? String(seed.sprint_id) : "");
  const [periodId, setPeriodId] = useState(seed?.period_id ?? "");
  const [teamId, setTeamId] = useState(seed?.team_id ?? "");
  const [maturity, setMaturity] = useState(seed?.maturity ?? "");

  const selectedMaturity = options.maturity_levels.find((m) => m.code === maturity);
  const unit = options.categories.find((c) => c.code === category)?.unit ?? null;
  const showPlatform = requiresPlatform(unit);

  const checklist = evaluatePastProductPublishChecklist(
    {
      name,
      summary: summary || null,
      description: description || null,
      category: category || null,
      platform: platform || null,
      source: source || null,
      slug: slug || null,
      sprint_id: source === "sprint_case" && sprintId ? Number(sprintId) : null,
      period_id: periodId || null,
      team_id: teamId || null,
    },
    unit,
  );

  function handleNameBlur() {
    if (!checkSimilar) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setSimilar([]);
      return;
    }
    startSimilarCheck(async () => {
      const matches = await checkSimilar(trimmed);
      setSimilar(matches);
    });
  }

  return (
    <div className={ui.stack_loose}>
      {state.success ? (
        <Notice
          tone="success"
          role="status"
          title={
            mode === "edit"
              ? "Değişiklikler incelemesiz kaydedildi."
              : state.published
                ? "Geçmiş dönem ürünü incelemesiz yayımlandı."
                : "Geçmiş dönem ürünü taslak olarak kaydedildi."
          }
        >
          <p>
            <Link href="/review/past-products" className={buttonClass({ variant: "secondary" })}>
              Taslak listesine dön
            </Link>
          </p>
        </Notice>
      ) : null}

      <PastProductChecklist checklist={checklist} />

      <form action={submit} className={form.form} noValidate>
        <TextField
          id="past-name"
          name="name"
          label="Ürün adı"
          required
          maxLength={PRODUCT_TEXT_LIMITS.name.max}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={handleNameBlur}
          error={state.fieldErrors?.name}
          help="Taslak kaydetmek için yalnızca ürün adı zorunludur."
        />

        <SimilarProductWarning matches={similar} />

        <div className={form.pair}>
          <div
            className={form.field}
            data-invalid={state.fieldErrors?.period_id ? "true" : undefined}
          >
            <label htmlFor="past-period">Dönem</label>
            <select
              id="past-period"
              name="period_id"
              value={periodId}
              onChange={(e) => setPeriodId(e.target.value)}
              aria-invalid={state.fieldErrors?.period_id ? true : undefined}
            >
              <option value="">Dönem seçin</option>
              {options.periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {state.fieldErrors?.period_id ? (
              <p className={form.error}>{state.fieldErrors.period_id}</p>
            ) : (
              <p className={form.help}>
                Ürünün geliştirildiği dönem (yayın tarihinden bağımsızdır).
              </p>
            )}
          </div>

          <div
            className={form.field}
            data-invalid={state.fieldErrors?.team_id ? "true" : undefined}
          >
            <label htmlFor="past-team">Ekip</label>
            <select
              id="past-team"
              name="team_id"
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              aria-invalid={state.fieldErrors?.team_id ? true : undefined}
            >
              <option value="">Ekip seçin</option>
              {options.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.is_active ? t.name : `${t.name} (Pasif)`}
                </option>
              ))}
            </select>
            {state.fieldErrors?.team_id ? (
              <p className={form.error}>{state.fieldErrors.team_id}</p>
            ) : null}
          </div>
        </div>

        <TextField
          id="past-summary"
          name="summary"
          label="Özet"
          maxLength={PRODUCT_TEXT_LIMITS.summary.max}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          error={state.fieldErrors?.summary}
          help={`Yayımlamak için ${PRODUCT_TEXT_LIMITS.summary.min}–${PRODUCT_TEXT_LIMITS.summary.max} karakter.`}
        />

        <div
          className={form.field}
          data-invalid={state.fieldErrors?.description ? "true" : undefined}
        >
          <label htmlFor="past-description">Açıklama</label>
          <textarea
            id="past-description"
            name="description"
            rows={6}
            maxLength={PRODUCT_TEXT_LIMITS.description.max}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-invalid={state.fieldErrors?.description ? true : undefined}
          />
          {state.fieldErrors?.description ? (
            <p className={form.error}>{state.fieldErrors.description}</p>
          ) : (
            <p className={form.help}>
              En fazla {PRODUCT_TEXT_LIMITS.description.max} karakter. Geçmiş dönem ürünlerinde 300
              karakter alt sınırı uygulanmaz.
            </p>
          )}
        </div>

        <div className={form.pair}>
          <div
            className={form.field}
            data-invalid={state.fieldErrors?.category ? "true" : undefined}
          >
            <label htmlFor="past-category">Kategori</label>
            <select
              id="past-category"
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-invalid={state.fieldErrors?.category ? true : undefined}
            >
              <option value="">Kategori seçin</option>
              {/* Yalnız aktif kategoriler, birim başlıklarıyla (T-145); kayıtlı pasif değer korunur. */}
              {groupByUnit(
                options.categories
                  .filter((c) => c.isActive !== false || c.code === seed?.category)
                  .map((c) => ({ ...c, unit: c.unit ?? null })),
              ).map((group) => {
                const items = group.items.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ));
                return group.label ? (
                  <optgroup key={group.label} label={group.label}>
                    {items}
                  </optgroup>
                ) : (
                  items
                );
              })}
            </select>
            {state.fieldErrors?.category ? (
              <p className={form.error}>{state.fieldErrors.category}</p>
            ) : null}
          </div>

          {showPlatform ? null : <input type="hidden" name="platform" value={platform} />}
          {showPlatform ? (
            <div
              className={form.field}
              data-invalid={state.fieldErrors?.platform ? "true" : undefined}
            >
              <label htmlFor="past-platform">Platform</label>
              <select
                id="past-platform"
                name="platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                aria-invalid={state.fieldErrors?.platform ? true : undefined}
              >
                <option value="">Platform seçin</option>
                {options.platforms.map((pl) => (
                  <option key={pl.code} value={pl.code}>
                    {pl.label}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.platform ? (
                <p className={form.error}>{state.fieldErrors.platform}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className={form.pair}>
          <div className={form.field} data-invalid={state.fieldErrors?.source ? "true" : undefined}>
            <label htmlFor="past-source">Kaynak</label>
            <select
              id="past-source"
              name="source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              aria-invalid={state.fieldErrors?.source ? true : undefined}
            >
              <option value="">Kaynak seçin</option>
              {options.sources.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
            </select>
            {state.fieldErrors?.source ? (
              <p className={form.error}>{state.fieldErrors.source}</p>
            ) : null}
          </div>

          <TextField
            id="past-slug"
            name="slug"
            label="Sayfa adresi"
            maxLength={SLUG_LIMITS.max}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            error={state.fieldErrors?.slug}
            help="Küçük harf (a–z), rakam ve tire (-); vitrin URL'inde kullanılır."
          />
        </div>

        {source === "sprint_case" ? (
          <div
            className={form.field}
            data-invalid={state.fieldErrors?.sprint_id ? "true" : undefined}
          >
            <label htmlFor="past-sprint">Sprint</label>
            <select
              id="past-sprint"
              name="sprint_id"
              value={sprintId}
              onChange={(e) => setSprintId(e.target.value)}
              aria-invalid={state.fieldErrors?.sprint_id ? true : undefined}
            >
              <option value="">Sprint seçin</option>
              {options.sprints.map((sp) => (
                <option key={sp.id} value={String(sp.id)}>
                  {sp.label}
                </option>
              ))}
            </select>
            {state.fieldErrors?.sprint_id ? (
              <p className={form.error}>{state.fieldErrors.sprint_id}</p>
            ) : null}
          </div>
        ) : null}

        <div className={form.pair}>
          <div className={form.field}>
            <label htmlFor="past-maturity">Olgunluk seviyesi</label>
            <select
              id="past-maturity"
              name="maturity"
              value={maturity}
              onChange={(e) => setMaturity(e.target.value)}
            >
              <option value="">Seçilmedi</option>
              {options.maturity_levels.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.label}
                </option>
              ))}
            </select>
            {selectedMaturity?.description ? (
              <p className={form.help}>{selectedMaturity.description}</p>
            ) : null}
          </div>

          <div className={form.field}>
            <label htmlFor="past-partner">Partner (isteğe bağlı)</label>
            <select id="past-partner" name="partner_id" defaultValue={seed?.partner_id ?? ""}>
              <option value="">Seçilmedi</option>
              {options.partners.map((partner) => (
                <option key={partner.id} value={partner.id}>
                  {partner.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={form.pair}>
          <TextField
            id="past-support-email"
            name="support_email"
            label="Destek e-postası (isteğe bağlı)"
            type="email"
            defaultValue={seed?.support_email ?? ""}
            error={state.fieldErrors?.support_email}
          />
          <TextField
            id="past-video-url"
            name="video_url"
            label="Tanıtım videosu (isteğe bağlı)"
            type="url"
            defaultValue={seed?.video_url ?? ""}
            error={state.fieldErrors?.video_url}
            help="Yalnızca https:// bağlantısı kabul edilir."
          />
        </div>

        {options.technologies.length > 0 ? (
          <fieldset className={form.field}>
            <legend>Teknoloji etiketleri (en fazla 5)</legend>
            <div className={form.options}>
              {options.technologies.map((tech) => (
                <label key={tech.code} className={form.check}>
                  <input
                    type="checkbox"
                    name="technologies"
                    value={tech.code}
                    defaultChecked={seed?.technologies.includes(tech.code)}
                  />
                  <span>{tech.label}</span>
                </label>
              ))}
            </div>
            {state.fieldErrors?.technologies ? (
              <p className={form.error}>{state.fieldErrors.technologies}</p>
            ) : null}
          </fieldset>
        ) : null}

        {state.error ? <ErrorMessage message={state.error} /> : null}

        <div className={form.actions}>
          {mode === "edit" ? (
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "Kaydediliyor…" : "Değişiklikleri kaydet"}
            </Button>
          ) : (
            <>
              <Button
                type="submit"
                name="intent"
                value="publish"
                variant="primary"
                disabled={pending}
              >
                {pending ? "İşleniyor…" : "Kaydet ve yayımla"}
              </Button>
              <Button
                type="submit"
                name="intent"
                value="draft"
                variant="secondary"
                disabled={pending}
              >
                Taslak olarak kaydet
              </Button>
            </>
          )}
          <Link href="/review/past-products" className={buttonClass({ variant: "text" })}>
            Vazgeç
          </Link>
        </div>
      </form>
    </div>
  );
}
