"use client";

import { useState, useTransition } from "react";
import { unarchiveSelection } from "../actions";
import { validateSelectionTitle } from "../schemas";
import {
  SELECTION_DUPLICATE_TITLE,
  SELECTION_LIMITS,
  SELECTION_UNARCHIVE_TITLE_CONFLICT,
  type UnarchiveSelectionResult,
} from "../types";
import { SelectionCountedField } from "./SelectionCountedField";
import { SelectionStatusDialog } from "./SelectionStatusDialog";

type Props = {
  selectionId: string;
  /** Seçkinin ekrandaki son sürümü; geri getirme bu sürüme koşullu yapılır (AC-4.1.3-05 kalıbı). */
  version: string;
  /** Sunucunun önerdiği ad ("X (2)", o da doluysa "X (3)"…); alan bununla dolu açılır. */
  suggestedTitle: string;
  onUnarchived: (updatedAt: string) => void;
  /** Ad dışındaki hatalar (eski sürüm, yetki, bağlantı): pencere kapanır, hata durum alanında gösterilir. */
  onFailed: (outcome: Extract<UnarchiveSelectionResult, { ok: false }>) => void;
  onCancel: () => void;
};

/**
 * Arşivden geri getirmede başlık çakışması penceresi (T-170 · PO kararı 21 Ara). Etkin bir seçki aynı
 * başlığı taşıdığı için seçki yeni bir adla geri getirilir: ad alanı sunucunun önerisiyle dolu gelir,
 * değiştirilebilir. Ad değişikliği ve geri getirme veritabanında tek işlemde yapılır. Yazılan ad geçersizse
 * ya da o da çakışırsa hata alanın altında gösterilir, pencere açık kalır. Kabuk `SelectionStatusDialog`
 * (DESIGN.md · Pencere): tek ana buton, en sonda "Vazgeç"; işlem sürerken ana buton pasiftir.
 */
export function SelectionUnarchiveDialog({
  selectionId,
  version,
  suggestedTitle,
  onUnarchived,
  onFailed,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(suggestedTitle);
  const [fieldError, setFieldError] = useState<string>();
  const [pending, startSaving] = useTransition();

  function confirm() {
    const validation = validateSelectionTitle(title);
    if (!validation.ok) {
      setFieldError(validation.error);
      return;
    }
    startSaving(async () => {
      const outcome = await unarchiveSelection(selectionId, version, title);
      if (outcome.ok) {
        onUnarchived(outcome.updated_at);
        return;
      }
      if (outcome.title_conflict) {
        setFieldError(outcome.title_conflict.field_error ?? SELECTION_DUPLICATE_TITLE);
        return;
      }
      onFailed(outcome);
    });
  }

  return (
    <SelectionStatusDialog
      open
      title="Seçkiye yeni ad ver"
      confirmLabel={pending ? "Geri getiriliyor…" : "Geri Getir"}
      pending={pending}
      onConfirm={confirm}
      onCancel={onCancel}
    >
      <p>{SELECTION_UNARCHIVE_TITLE_CONFLICT}</p>
      <SelectionCountedField
        label="Yeni ad"
        name="title"
        value={title}
        onValueChange={(value) => {
          setTitle(value);
          setFieldError(undefined);
        }}
        min={SELECTION_LIMITS.title_min}
        max={SELECTION_LIMITS.title_max}
        required
        error={fieldError}
      />
    </SelectionStatusDialog>
  );
}
