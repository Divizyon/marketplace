"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import { formatDate } from "@/shared/format";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import { TextField } from "@/shared/ui/TextField";
import badge from "@/shared/ui/badge.module.css";
import form from "@/shared/ui/form.module.css";
import ui from "@/shared/ui/layout.module.css";
import table from "@/shared/ui/table.module.css";
import {
  GUEST_NAME_MAX_LENGTH,
  formatGuestShowcasePreview,
  normalizeGuestName,
} from "../schemas";
import type {
  GuestMemberFormAction,
  GuestMemberFormState,
  GuestMemberRow,
  ProjectRoleOption,
} from "../types";
import styles from "./GuestMembersEditor.module.css";

const INITIAL: GuestMemberFormState = {};

/**
 * Hesapsız ekip üyeleri ekleme, düzenleme, çıkarma, sıralama ve vitrin ad görünürlüğü
 * yönetimi (T-090 · US-6.2.3). E-posta veya profil bilgisi istenmez; görünürlük varsayılan kapalıdır.
 */
export function GuestMembersEditor({
  members,
  roles,
  upsertAction,
  removeAction,
  reorderAction,
  visibilityAction,
}: {
  members: GuestMemberRow[];
  roles: ProjectRoleOption[];
  upsertAction: GuestMemberFormAction;
  removeAction: (guest_id: string) => Promise<{ error?: string; success?: boolean }>;
  reorderAction: (ordered_ids: string[]) => Promise<{ error?: string; success?: boolean }>;
  visibilityAction: (
    guest_id: string,
    show_name: boolean,
  ) => Promise<{ error?: string; success?: boolean }>;
}) {
  const [state, submit, pending] = useActionState(upsertAction, INITIAL);
  const [editing, setEditing] = useState<GuestMemberRow | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [rowError, setRowError] = useState<string | null>(null);
  const [rowPending, startRowTransition] = useTransition();

  const effectiveName = nameInput || editing?.full_name || "";
  const hasDuplicateName =
    effectiveName.trim().length > 0 &&
    members.some(
      (m) =>
        m.id !== editing?.id &&
        normalizeGuestName(m.full_name) === normalizeGuestName(effectiveName),
    );

  function handleMove(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= members.length) return;
    const ids = members.map((m) => m.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(target, 0, moved);

    setRowError(null);
    startRowTransition(async () => {
      const res = await reorderAction(ids);
      if (res.error) setRowError(res.error);
    });
  }

  function handleRemove(guest_id: string) {
    setRowError(null);
    startRowTransition(async () => {
      const res = await removeAction(guest_id);
      if (res.error) setRowError(res.error);
      if (editing?.id === guest_id) {
        setEditing(null);
        setNameInput("");
      }
    });
  }

  function handleToggleVisibility(member: GuestMemberRow) {
    setRowError(null);
    startRowTransition(async () => {
      const res = await visibilityAction(member.id, !member.show_name_in_showcase);
      if (res.error) setRowError(res.error);
    });
  }

  const formKey = editing
    ? `edit-${editing.id}`
    : state.values
      ? JSON.stringify(state.values)
      : "new";

  return (
    <div className={ui.stack_loose}>
      <section className={ui.stack} aria-labelledby="guest-member-form-title">
        <h2 id="guest-member-form-title">
          {editing ? "Hesapsız üyeyi düzenle" : "Hesapsız üye ekle"}
        </h2>

        <form key={formKey} action={submit} className={form.form} noValidate>
          {editing ? <input type="hidden" name="guest_id" value={editing.id} /> : null}

          <TextField
            id="guest-full-name"
            name="full_name"
            label="Ad soyad"
            required
            maxLength={GUEST_NAME_MAX_LENGTH}
            defaultValue={editing?.full_name ?? state.values?.full_name ?? ""}
            onChange={(e) => setNameInput(e.target.value)}
            error={state.fieldErrors?.full_name}
            help="E-posta veya profil gerekmez. Yeni üyelerin adı vitrinde varsayılan olarak gizlidir."
          />

          {hasDuplicateName ? (
            <Notice
              tone="info"
              role="status"
              title="Aynı adla kayıtlı bir hesapsız üye zaten var"
            >
              <p>Kayıt engellenmez; aynı kişiyi ikinci kez eklemediğinizden emin olun.</p>
            </Notice>
          ) : null}

          <div className={form.field}>
            <label htmlFor="guest-role">Proje rolü (isteğe bağlı)</label>
            <select
              id="guest-role"
              name="project_role"
              defaultValue={editing?.project_role ?? state.values?.project_role ?? ""}
            >
              <option value="">Rol seçilmedi</option>
              {roles.map((role) => (
                <option key={role.code} value={role.code}>
                  {role.label}
                </option>
              ))}
            </select>
          </div>

          {state.duplicate_warning ? (
            <Notice tone="info" role="status" title={state.duplicate_warning} />
          ) : null}
          {state.error ? <ErrorMessage message={state.error} /> : null}
          {state.success ? (
            <Notice tone="success" role="status" title="Hesapsız üye kaydedildi." />
          ) : null}

          <div className={form.actions}>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "Kaydediliyor…" : editing ? "Değişiklikleri kaydet" : "Hesapsız üye ekle"}
            </Button>
            {editing ? (
              <Button
                variant="text"
                disabled={pending}
                onClick={() => {
                  setEditing(null);
                  setNameInput("");
                }}
              >
                Vazgeç
              </Button>
            ) : null}
          </div>
        </form>
      </section>

      <section className={ui.stack} aria-labelledby="guest-members-list-title">
        <h2 id="guest-members-list-title">Hesapsız ekip üyeleri</h2>
        {rowError ? <ErrorMessage message={rowError} /> : null}
        {members.length === 0 ? (
          <p className={ui.muted}>Henüz hesapsız ekip üyesi eklenmemiş.</p>
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <caption className="visually_hidden">Hesapsız ekip üyeleri</caption>
              <thead>
                <tr>
                  <th scope="col">Üye</th>
                  <th scope="col">Vitrin görünümü</th>
                  <th scope="col">Vitrinde adı görünsün</th>
                  <th scope="col">
                    <span className="visually_hidden">İşlemler</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {members.map((member, index) => (
                  <tr key={member.id}>
                    <th scope="row" className={styles.name}>
                      <span>{member.full_name}</span>
                      {member.project_role_label ? (
                        <span className={`${ui.small} ${ui.muted}`}>
                          {member.project_role_label}
                        </span>
                      ) : null}
                    </th>
                    <td>
                      <span>
                        {formatGuestShowcasePreview(
                          member.full_name,
                          member.project_role_label,
                          member.show_name_in_showcase,
                        )}
                      </span>
                    </td>
                    <td>
                      <div className={ui.stack}>
                        <label className={form.check}>
                          <input
                            type="checkbox"
                            checked={member.show_name_in_showcase}
                            disabled={rowPending}
                            onChange={() => handleToggleVisibility(member)}
                          />
                          <span
                            className={
                              member.show_name_in_showcase
                                ? `${badge.badge} ${badge.accent}`
                                : badge.badge
                            }
                          >
                            {member.show_name_in_showcase ? "Açık" : "Kapalı"}
                          </span>
                        </label>
                        {member.show_name_in_showcase && member.name_visibility_granted_at ? (
                          <span className={`${ui.small} ${ui.muted}`}>
                            İzin tarihi: {formatDate(member.name_visibility_granted_at)}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <div className={styles.actions}>
                        <Button
                          variant="secondary"
                          compact
                          disabled={rowPending || index === 0}
                          onClick={() => handleMove(index, -1)}
                        >
                          Yukarı
                        </Button>
                        <Button
                          variant="secondary"
                          compact
                          disabled={rowPending || index === members.length - 1}
                          onClick={() => handleMove(index, 1)}
                        >
                          Aşağı
                        </Button>
                        <Button
                          variant="secondary"
                          compact
                          disabled={rowPending}
                          onClick={() =>
                            startTransition(() => {
                              setEditing(member);
                              setNameInput(member.full_name);
                            })
                          }
                        >
                          Düzenle
                        </Button>
                        <Button
                          variant="text"
                          compact
                          disabled={rowPending}
                          onClick={() => handleRemove(member.id)}
                        >
                          Çıkar
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
