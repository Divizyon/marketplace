"use client";

import { startTransition, useActionState, useEffect, useId, useRef } from "react";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import styles from "@/shared/ui/dialog.module.css";
import form from "@/shared/ui/form.module.css";
import ui from "@/shared/ui/layout.module.css";
import panel from "@/shared/ui/panel.module.css";
import type {
  RevertTransferAction,
  TransferFormAction,
  TransferFormState,
  TransferPanelData,
} from "../types";

const INITIAL_TRANSFER: TransferFormState = {};

/**
 * Ürün yönetimini aktif katılımcıya devretme ve devri geri alma paneli (T-091 · US-6.2.4).
 * - Devir alıcıları yalnızca aktif katılımcılardır (`is_active = true`).
 * - Kişi hesapsız üye olarak kayıtlıysa hesabıyla eşleştirilir (mükerrer görünmez).
 * - Devir geri alınınca yalnızca `is_owner` kaldırılır; kişi `product_members` kaydında kalır.
 */
export function TransferManagementPanel({
  product_name,
  data,
  transferAction,
  revertAction,
}: {
  product_name: string;
  data: TransferPanelData;
  transferAction: TransferFormAction;
  revertAction: RevertTransferAction;
}) {
  const transferDialog = useRef<HTMLDialogElement>(null);
  const revertDialog = useRef<HTMLDialogElement>(null);
  const transferTitleId = useId();
  const revertTitleId = useId();
  const targetId = useId();
  const guestId = useId();

  const [transferState, submitTransfer, transferPending] = useActionState(
    transferAction,
    INITIAL_TRANSFER,
  );
  const [revertState, submitRevert, revertPending] = useActionState(
    revertAction,
    INITIAL_FORM_STATE,
  );

  useEffect(() => {
    if (transferState.success) transferDialog.current?.close();
  }, [transferState]);

  useEffect(() => {
    if (revertState.success) revertDialog.current?.close();
  }, [revertState]);

  return (
    <section className={panel.card} aria-labelledby="transfer-management-title">
      <div className={ui.stack}>
        <h2 id="transfer-management-title">Ürün yönetimi ve sahiplik devri</h2>

        <p>
          <strong>Mevcut Ürün Sahibi:</strong>{" "}
          {data.current_owner
            ? (data.current_owner.name ?? data.current_owner.user_id)
            : "Program Ekibi yönetiminde (Ürün Sahibi atanmamış)"}
        </p>

        {transferState.success ? (
          <Notice
            tone="success"
            role="status"
            title="Ürün yönetimi devredildi."
          >
            <p>
              Devralan kişi Ürün Sahibi olarak atandı ve ürün “Ürünlerim” listesinde görünecektir.
            </p>
          </Notice>
        ) : null}

        {revertState.success ? (
          <Notice
            tone="success"
            role="status"
            title="Yönetim devri geri alındı."
          >
            <p>
              Yalnızca Ürün Sahibi yetkisi kaldırıldı; kişi ürün ekibi üyeliğinde kalmaya devam eder.
            </p>
          </Notice>
        ) : null}

        <div className={ui.row}>
          <Button variant="secondary" onClick={() => transferDialog.current?.showModal()}>
            Yönetimi devret
          </Button>
          {data.current_owner ? (
            <Button variant="text" onClick={() => revertDialog.current?.showModal()}>
              Devri geri al
            </Button>
          ) : null}
        </div>
      </div>

      <dialog
        ref={transferDialog}
        className={styles.dialog}
        aria-labelledby={transferTitleId}
        onCancel={(event) => {
          if (transferPending) event.preventDefault();
        }}
      >
        <form action={submitTransfer} className={styles.body} noValidate>
          <h3 id={transferTitleId}>Ürün yönetimini devret</h3>
          <p>
            “{product_name}” ürününün Ürün Sahibi yetkisi seçilen aktif katılımcıya devredilecek.
            Sonraki güncellemeler E1 kurallarıyla yapılır.
          </p>

          <div
            className={form.field}
            data-invalid={transferState.fieldErrors?.target_user_id ? "true" : undefined}
          >
            <label htmlFor={targetId}>Devralacak kişi (aktif katılımcı)</label>
            <select
              id={targetId}
              name="target_user_id"
              defaultValue={transferState.values?.target_user_id ?? ""}
              aria-invalid={transferState.fieldErrors?.target_user_id ? true : undefined}
            >
              <option value="">Katılımcı seçin</option>
              {data.candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.surname}
                </option>
              ))}
            </select>
            {transferState.fieldErrors?.target_user_id ? (
              <p className={form.error}>{transferState.fieldErrors.target_user_id}</p>
            ) : (
              <p className={form.help}>Yalnızca Çekirdek listedeki aktif katılımcılar listelenir.</p>
            )}
          </div>

          {data.unmatched_guests.length > 0 ? (
            <div className={form.field}>
              <label htmlFor={guestId}>Hesapsız üyeyle eşleştir (isteğe bağlı)</label>
              <select
                id={guestId}
                name="matched_guest_member_id"
                defaultValue={transferState.values?.matched_guest_member_id ?? ""}
              >
                <option value="">Eşleştirme yapma</option>
                {data.unmatched_guests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.full_name}
                    {g.project_role_label ? ` · ${g.project_role_label}` : ""}
                  </option>
                ))}
              </select>
              <p className={form.help}>
                Kişi hesapsız üye olarak kayıtlıysa hesabıyla eşleştirilir ve iki kez görünmez.
              </p>
            </div>
          ) : null}

          {transferState.error ? <ErrorMessage message={transferState.error} /> : null}

          <div className={form.actions}>
            <Button type="submit" variant="primary" disabled={transferPending}>
              {transferPending ? "Devrediliyor…" : "Devri onayla"}
            </Button>
            <Button
              variant="text"
              disabled={transferPending}
              onClick={() => transferDialog.current?.close()}
            >
              Vazgeç
            </Button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={revertDialog}
        className={styles.dialog}
        aria-labelledby={revertTitleId}
        onCancel={(event) => {
          if (revertPending) event.preventDefault();
        }}
      >
        <div className={styles.body}>
          <h3 id={revertTitleId}>Yönetim devrini geri al</h3>
          <p>
            “{product_name}” ürününde yalnızca Ürün Sahibi yetkisi kaldırılacak; mevcut kişi ürün
            ekibi üyeliğinde kalacak ve yönetim Program Ekibi’ne dönecektir.
          </p>
          {revertState.error ? <ErrorMessage message={revertState.error} /> : null}
          <div className={form.actions}>
            <Button
              variant="primary"
              disabled={revertPending}
              onClick={() => startTransition(() => submitRevert())}
            >
              {revertPending ? "Geri alınıyor…" : "Devri geri al"}
            </Button>
            <Button
              variant="text"
              disabled={revertPending}
              onClick={() => revertDialog.current?.close()}
            >
              Vazgeç
            </Button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
