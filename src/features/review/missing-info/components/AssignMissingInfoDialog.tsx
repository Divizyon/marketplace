"use client";

import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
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
  MATURITY_NOT_ASSIGNABLE_REASON,
  type FillMissingInfoFieldErrors,
  type FillMissingInfoSummary,
  type MaturityOption,
  type MissingInfoProductRow,
} from "../types";
import styles from "./MissingInfoManager.module.css";

type AssignMissingInfoDialogProps = {
  mode: "single" | "bulk";
  products: MissingInfoProductRow[];
  sprints: SprintOption[];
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
 * Olgunluk alanı yalnızca hedef ürünlerin tamamı `can_assign_maturity` ise etkindir.
 */
export function AssignMissingInfoDialog({
  mode,
  products,
  sprints,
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
  const sprintIdField = useId();
  const sprintErrorId = useId();
  const maturityIdField = useId();
  const maturityHelpId = useId();
  const maturityErrorId = useId();

  const [sprintId, setSprintId] = useState("");
  const [maturity, setMaturity] = useState<Maturity | "">("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FillMissingInfoFieldErrors>({});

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
    setSprintId("");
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

    const effectiveMaturity = maturityAllowed && maturity ? maturity : null;
    if (!sprintId && !effectiveMaturity) {
      setError("En az bir alan seçmelisin: sprint veya olgunluk.");
      return;
    }

    setPending(true);
    setError(null);
    setFieldErrors({});

    try {
      const result = await fillProductMissingInfoAction({
        product_ids: products.map((product) => product.id),
        sprint_id: sprintId ? Number(sprintId) : null,
        maturity: effectiveMaturity,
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
  const hasSelection = Boolean(sprintId || (maturityAllowed && maturity));
  const submitDisabled = pending || products.length === 0 || !hasSelection;

  const maturityReason =
    mode === "bulk"
      ? `${MATURITY_NOT_ASSIGNABLE_REASON} Seçili ürünlerden en az biri bu koşulu sağlamıyor.`
      : MATURITY_NOT_ASSIGNABLE_REASON;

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
