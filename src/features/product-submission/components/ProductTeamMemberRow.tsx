"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";
import badge from "@/shared/ui/badge.module.css";
import { Button } from "@/shared/ui/Button";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import tone from "@/shared/ui/tone.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import layout from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
import { changeTeamMemberRole, removeTeamMember } from "../team-actions";
import { TEAM_FIELDS } from "../team-schemas";
import type { ProductTeamMember, TeamActionState } from "../team-types";
import type { SelectOption } from "../types";
import styles from "./ProductTeam.module.css";

const INITIAL_STATE: TeamActionState = {};

/** Ad okunamadıysa "Ekip üyesi" (team-types.ts · name). */
export function memberDisplayName(member: Pick<ProductTeamMember, "name">) {
  return member.name ?? "Ekip üyesi";
}

/**
 * Ekip listesindeki tek üye (US-1.3.1). Rol her üye tarafından güncellenebilir (AC-1.3.1-03);
 * çıkarma düğmesi yalnızca Ürün Sahibi'ne ve Ürün Sahibi olmayan üyelerde görünür (AC-1.3.1-01).
 * Görünürlük yalnızca ekrandır; yetkiyi action'lar lib/auth ile ayrıca kontrol eder.
 */
export function ProductTeamMemberRow({
  productId,
  member,
  roles,
  canRemove,
}: {
  productId: string;
  member: ProductTeamMember;
  roles: SelectOption[];
  canRemove: boolean;
}) {
  const roleSelect = useRef<HTMLSelectElement>(null);
  const [roleState, roleAction, rolePending] = useActionState(
    async (previous: TeamActionState, formData: FormData): Promise<TeamActionState> => {
      let result: TeamActionState;
      try {
        result = await changeTeamMemberRole(productId, previous, formData);
      } catch {
        result = {
          error: "Rol şu an güncellenemedi. Bağlantınızı kontrol edip tekrar deneyin.",
        };
      }
      if (!result.success && roleSelect.current) {
        roleSelect.current.value = member.project_role ?? "";
      }
      return result;
    },
    INITIAL_STATE,
  );
  const [removeState, removeAction, removePending] = useActionState(
    removeTeamMember.bind(null, productId),
    INITIAL_STATE,
  );
  const name = memberDisplayName(member);
  const roleSelectId = `role-${member.user_id}`;

  // <form action> React 19'da gönderimden sonra formu sıfırlar; seçili rol kaybolmasın diye
  // action elle çağrılır (ProductForm ile aynı kalıp).
  function submitRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => roleAction(formData));
  }

  function submitRemove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(`${name} ürün ekibinden çıkarılsın mı?`)) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => removeAction(formData));
  }

  const roleError = roleState.fieldErrors?.project_role;

  return (
    <li className={`${layout.box} ${styles.member}`} aria-label={name}>
      <p className={styles.head}>
        <span aria-hidden className={`${styles.avatar} ${tone.tone}`} data-tone={toneOf(name)}>
          {initialOf(name)}
        </span>
        <strong className={styles.name}>{name}</strong>{" "}
        {member.is_owner ? (
          <span className={`${badge.badge} ${badge.accent}`}>Ürün Sahibi</span>
        ) : null}
      </p>

      <form onSubmit={submitRole} className={form.field} noValidate>
        <input type="hidden" name={TEAM_FIELDS.userId} value={member.user_id} />
        <label htmlFor={roleSelectId}>Proje rolü</label>
        <select
          id={roleSelectId}
          ref={roleSelect}
          name={TEAM_FIELDS.projectRole}
          defaultValue={member.project_role ?? ""}
          disabled={rolePending}
          aria-invalid={roleError ? true : undefined}
          aria-describedby={roleError ? `${roleSelectId}-error` : undefined}
          required
        >
          <option value="" disabled>
            Rol seçin
          </option>
          {roles.map((role) => (
            <option key={role.value} value={role.value}>
              {role.label}
            </option>
          ))}
        </select>
        {roleError ? (
          <span id={`${roleSelectId}-error`} className={form.error}>
            <WarningIcon size={16} />
            <span>{roleError}</span>
          </span>
        ) : null}
        <div className={form.actions}>
          <Button variant="secondary" type="submit" disabled={rolePending}>
            {rolePending ? "Kaydediliyor…" : "Rolü kaydet"}
          </Button>
        </div>
      </form>
      {roleState.error ? <ErrorMessage message={roleState.error} /> : null}
      {roleState.success ? <Notice tone="success" role="status" title="Rol kaydedildi." /> : null}

      {canRemove ? (
        <form onSubmit={submitRemove} className={layout.stack_tight}>
          <input type="hidden" name={TEAM_FIELDS.userId} value={member.user_id} />
          <div className={form.actions}>
            <Button variant="secondary" type="submit" disabled={removePending}>
              {removePending ? "Çıkarılıyor…" : "Ekipten çıkar"}
            </Button>
          </div>
          {removeState.error ? <ErrorMessage message={removeState.error} /> : null}
        </form>
      ) : null}
    </li>
  );
}
