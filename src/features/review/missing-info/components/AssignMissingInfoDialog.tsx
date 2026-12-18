"use client";

import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import type { PeriodOption } from "@/shared/periods/types";
import type { Maturity } from "@/shared/product-status";
import type { SprintOption } from "@/shared/sprints/types";
import { Button, buttonClass, type ButtonVariant } from "@/shared/ui/Button";
import dialogStyles from "@/shared/ui/dialog.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import ui from "@/shared/ui/layout.module.css";
import { useDisclosure } from "@/shared/ui/useDisclosure";
import { fillProductMissingInfoAction } from "../actions";
import {
  AT_LEAST_ONE_FIELD_ERROR,
  MATURITY_REQUIRES_PASSIVE_TEAM,
  type FillMissingInfoFieldErrors,
  type FillMissingInfoSummary,
  type MaturityOption,
  type MissingInfoProductRow,
  type TeamOption,
} from "../types";
import styles from "./MissingInfoManager.module.css";

type AssignMissingInfoDialogProps = {
  mode: "single" | "bulk";
  products: MissingInfoProductRow[];
  teams: TeamOption[];
  sprints: SprintOption[];
  /** Silinmemiş dönemler (`shared/periods` · `listPeriods`). */
  periods: PeriodOption[];
  maturityLevels: MaturityOption[];
  triggerLabel: string;
  triggerVariant: ButtonVariant;
  triggerAriaLabel?: string;
  disabled?: boolean;
  onCompleted: (summary: FillMissingInfoSummary, products: MissingInfoProductRow[]) => void;
};

/**
 * Tekli veya toplu eksik bilgi atama penceresi (T-085, DESIGN.md · Pencere).
 * `dialog.module.css` + `useDisclosure` kalıbını kullanır.
 * Ekip bir kez atanır: tüm hedef ürünlerin ekibi doluysa Ekip alanı pasif olur.
 * Dönem de aynı kuralla (AC-5.2.3-01): tüm hedef ürünlerin dönemi doluysa Dönem alanı pasif olur;
 * toplu atamada dönemi dolu ürünler sunucuda atlanır.
 * Olgunluk alanı yalnızca hedef ürünlerin tamamı `can_assign_maturity` ise etkindir.
 */
export function AssignMissingInfoDialog({
  mode,
  products,
  teams,
  sprints,
  periods,
  maturityLevels,
  triggerLabel,
  triggerVariant,
  triggerAriaLabel,
  disabled = false,
  onCompleted,
}: AssignMissingInfoDialogProps) {
  const { open, close, rootRef, buttonProps, panelProps } = useDisclosure();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const titleId = useId();
  const teamIdField = useId();
  const teamHelpId = useId();
  const teamErrorId = useId();
  const sprintIdField = useId();
  const sprintErrorId = useId();
  const periodIdField = useId();
  const periodHelpId = useId();
  const periodErrorId = useId();
  const maturityIdField = useId();
  const maturityHelpId = useId();
  const maturityErrorId = useId();

  const [teamId, setTeamId] = useState("");
  const [sprintId, setSprintId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [maturity, setMaturity] = useState<Maturity | "">("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FillMissingInfoFieldErrors>({});

  const activeTeams = useMemo(() => teams.filter((team) => team.is_active), [teams]);
  const passiveTeams = useMemo(() => teams.filter((team) => !team.is_active), [teams]);

  const filledTeamCount = useMemo(
    () => products.filter((product) => product.team_id !== null).length,
    [products],
  );
  const allTeamsFilled = products.length > 0 && filledTeamCount === products.length;
  const teamAllowed = products.length > 0 && !allTeamsFilled;

  const filledPeriodCount = useMemo(
    () => products.filter((product) => product.period_id !== null).length,
    [products],
  );
  const allPeriodsFilled = products.length > 0 && filledPeriodCount === products.length;
  const periodAllowed = products.length > 0 && !allPeriodsFilled;

  const maturityAllowed =
    products.length > 0 && products.every((product) => product.can_assign_maturity);

  const selectedMaturity = useMemo(
    () => maturityLevels.find((level) => level.code === maturity) ?? null,
    [maturityLevels, maturity],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const isDialogOpen = dialog.open || dialog.hasAttribute("open");
    if (open) {
      if (!isDialogOpen) dialog.showModal();
    } else if (isDialogOpen) {
      dialog.close();
    }
  }, [open]);

  function resetForm() {
    setTeamId("");
    setSprintId("");
    setPeriodId("");
    setMaturity("");
    setError(null);
    setFieldErrors({});
  }

  function handleClose() {
    resetForm();
    close(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || products.length === 0) return;

    const effectiveTeamId = teamAllowed && teamId ? teamId : null;
    const effectivePeriodId = periodAllowed && periodId ? periodId : null;
    const effectiveMaturity = maturityAllowed && maturity ? maturity : null;
    if (!effectiveTeamId && !sprintId && !effectivePeriodId && !effectiveMaturity) {
      setError(AT_LEAST_ONE_FIELD_ERROR);
      return;
    }

    setPending(true);
    setError(null);
    setFieldErrors({});

    try {
      const result = await fillProductMissingInfoAction({
        product_ids: products.map((product) => product.id),
        team_id: effectiveTeamId,
        sprint_id: sprintId ? Number(sprintId) : null,
        maturity: effectiveMaturity,
        period_id: effectivePeriodId,
      });

      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      onCompleted(result.data, products);
      handleClose();
    } catch {
      setError("Eksik bilgiler şu an kaydedilemiyor. Tekrar dene.");
    } finally {
      setPending(false);
    }
  }

  const singleProductName = products[0]?.name?.trim() || "İsimsiz ürün";
  const hasSelection = Boolean(
    (teamAllowed && teamId) ||
    sprintId ||
    (periodAllowed && periodId) ||
    (maturityAllowed && maturity),
  );
  const submitDisabled = pending || products.length === 0 || !hasSelection;

  const teamHelpText = allTeamsFilled
    ? "Ekip bir kez atanır, değiştirilemez."
    : mode === "bulk" && filledTeamCount > 0
      ? `Ekibi dolu ${filledTeamCount} ürün atlanacak.`
      : null;

  const teamDescribedBy =
    [teamHelpText ? teamHelpId : null, fieldErrors.team_id ? teamErrorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  const periodHelpText = allPeriodsFilled
    ? "Dönem bir kez atanır, buradan değiştirilemez."
    : mode === "bulk" && filledPeriodCount > 0
      ? `Dönemi dolu ${filledPeriodCount} ürün atlanacak.`
      : null;

  const periodDescribedBy =
    [periodHelpText ? periodHelpId : null, fieldErrors.period_id ? periodErrorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  const maturityReason =
    mode === "bulk"
      ? `${MATURITY_REQUIRES_PASSIVE_TEAM} Seçili ürünlerden en az biri bu koşulu sağlamıyor.`
      : MATURITY_REQUIRES_PASSIVE_TEAM;

  const maturityDescribedBy =
    [
      !maturityAllowed || selectedMaturity?.description ? maturityHelpId : null,
      fieldErrors.maturity ? maturityErrorId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div ref={rootRef} className={styles.dialog_trigger_wrap}>
      <button
        {...buttonProps}
        className={buttonClass({ variant: triggerVariant })}
        disabled={disabled}
        aria-label={triggerAriaLabel}
      >
        {triggerLabel}
      </button>

      <dialog
        ref={dialogRef}
        id={panelProps.id}
        className={dialogStyles.dialog}
        aria-labelledby={titleId}
        onClose={resetForm}
        onCancel={(event) => {
          event.preventDefault();
          if (!pending) handleClose();
        }}
        onKeyDown={(event) => {
          if (pending && event.key === "Escape") {
            event.stopPropagation();
          }
        }}
      >
        <form className={dialogStyles.body} onSubmit={handleSubmit} noValidate>
          <div className={ui.stack_tight}>
            <h2 id={titleId}>
              {mode === "bulk" ? "Toplu eksik bilgi ata" : "Eksik bilgi ata"}
            </h2>
            <p className={ui.muted}>
              {mode === "bulk"
                ? `Seçili ${products.length} ürün için atamak istediğin alanları seç.`
                : `“${singleProductName}” için atamak istediğin alanları seç.`}
            </p>
          </div>

          <div className={form.field}>
            <label htmlFor={teamIdField}>Ekip</label>
            <select
              id={teamIdField}
              value={teamAllowed ? teamId : ""}
              disabled={!teamAllowed || pending}
              onChange={(event) => setTeamId(event.target.value)}
              aria-invalid={Boolean(fieldErrors.team_id)}
              aria-describedby={teamDescribedBy}
            >
              <option value="">Değiştirme</option>
              {activeTeams.length > 0 ? (
                <optgroup label="Aktif ekipler">
                  {activeTeams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {passiveTeams.length > 0 ? (
                <optgroup label="Pasif ekipler">
                  {passiveTeams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name} (Pasif)
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
            {teamHelpText ? (
              <small className={form.help} id={teamHelpId}>
                {teamHelpText}
              </small>
            ) : null}
            {fieldErrors.team_id ? (
              <small className={form.error} id={teamErrorId} role="alert">
                <WarningIcon size={16} />
                {fieldErrors.team_id}
              </small>
            ) : null}
          </div>

          <div className={form.field}>
            <label htmlFor={sprintIdField}>Sprint</label>
            <select
              id={sprintIdField}
              value={sprintId}
              disabled={pending}
              onChange={(event) => setSprintId(event.target.value)}
              aria-invalid={Boolean(fieldErrors.sprint_id)}
              aria-describedby={fieldErrors.sprint_id ? sprintErrorId : undefined}
            >
              <option value="">Değiştirme</option>
              {sprints.map((sprint) => (
                <option key={sprint.id} value={String(sprint.id)}>
                  {sprint.label}
                </option>
              ))}
            </select>
            {fieldErrors.sprint_id ? (
              <small className={form.error} id={sprintErrorId} role="alert">
                <WarningIcon size={16} />
                {fieldErrors.sprint_id}
              </small>
            ) : null}
          </div>

          <div className={form.field}>
            <label htmlFor={periodIdField}>Dönem</label>
            <select
              id={periodIdField}
              value={periodAllowed ? periodId : ""}
              disabled={!periodAllowed || pending}
              onChange={(event) => setPeriodId(event.target.value)}
              aria-invalid={Boolean(fieldErrors.period_id)}
              aria-describedby={periodDescribedBy}
            >
              <option value="">Değiştirme</option>
              {periods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.name}
                </option>
              ))}
            </select>
            {periodHelpText ? (
              <small className={form.help} id={periodHelpId}>
                {periodHelpText}
              </small>
            ) : null}
            {fieldErrors.period_id ? (
              <small className={form.error} id={periodErrorId} role="alert">
                <WarningIcon size={16} />
                {fieldErrors.period_id}
              </small>
            ) : null}
          </div>

          <div className={form.field}>
            <label htmlFor={maturityIdField}>Olgunluk</label>
            <select
              id={maturityIdField}
              value={maturityAllowed ? maturity : ""}
              disabled={!maturityAllowed || pending}
              onChange={(event) => setMaturity(event.target.value as Maturity | "")}
              aria-invalid={Boolean(fieldErrors.maturity)}
              aria-describedby={maturityDescribedBy}
            >
              <option value="">Değiştirme</option>
              {maturityLevels.map((level) => (
                <option key={level.code} value={level.code}>
                  {level.label}
                </option>
              ))}
            </select>
            {!maturityAllowed ? (
              <small className={form.help} id={maturityHelpId}>
                {maturityReason}
              </small>
            ) : selectedMaturity?.description ? (
              <small className={form.help} id={maturityHelpId}>
                {selectedMaturity.description}
              </small>
            ) : null}
            {fieldErrors.maturity ? (
              <small className={form.error} id={maturityErrorId} role="alert">
                <WarningIcon size={16} />
                {fieldErrors.maturity}
              </small>
            ) : null}
          </div>

          {error ? <ErrorMessage message={error} /> : null}

          <div className={form.actions}>
            <Button type="submit" variant="primary" disabled={submitDisabled}>
              {pending ? "Kaydediliyor…" : "Kaydet"}
            </Button>
            <Button variant="text" disabled={pending} onClick={handleClose}>
              Vazgeç
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
