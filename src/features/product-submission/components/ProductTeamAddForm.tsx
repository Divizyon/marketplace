"use client";

import { useSearchParams } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { TEAM_FOCUS_PARAM } from "../submission-checklist";
import { addTeamMember } from "../team-actions";
import { parseNewMember, TEAM_FIELDS } from "../team-schemas";
import type { TeamActionState, TeamField } from "../team-types";
import type { SelectOption } from "../types";

const INITIAL_STATE: TeamActionState = {};

/**
 * Üye ekleme formu (AC-1.3.1-01/02): kişi aktif katılımcı listesinden seçilir (e-posta ile arama
 * yok), proje rolü sabit listeden zorunlu, harici profil bağlantısı alanı yok. Yalnızca Ürün Sahibi'ne
 * gösterilir; yetkiyi action ayrıca kontrol eder. Ekipte olan kişiler listede yer almaz.
 */
export function ProductTeamAddForm({
  productId,
  candidates,
  roles,
}: {
  productId: string;
  candidates: SelectOption[];
  roles: SelectOption[];
}) {
  // Kontrol listesinin ekip maddesinden gelindiyse (?focus=team) "Üye ekle" vurgulanır ve
  // katılımcı seçimine odaklanılır (T-013 · AC-1.5.1-03, PO 7 Ara).
  const focused = useSearchParams()?.get(TEAM_FOCUS_PARAM.name) === TEAM_FOCUS_PARAM.value;
  const userSelect = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (!focused) return;
    userSelect.current?.scrollIntoView({ block: "center" });
    userSelect.current?.focus({ preventScroll: true });
  }, [focused]);
  const [state, formAction, pending] = useActionState(
    async (previous: TeamActionState, formData: FormData): Promise<TeamActionState> => {
      const parsed = parseNewMember(formData, {
        roles: new Set(roles.map((role) => role.value)),
        users: new Set(candidates.map((candidate) => candidate.value)),
      });
      if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };

      try {
        return await addTeamMember(productId, previous, formData);
      } catch {
        return { error: "Üye şu an eklenemedi. Bağlantınızı kontrol edip tekrar deneyin." };
      }
    },
    INITIAL_STATE,
  );
  // Son gönderimden sonra değiştirilen alanın hatası gizlenir (ProductForm ile aynı davranış).
  const [edited, setEdited] = useState<ReadonlySet<string>>(new Set());
  const errorFor = (field: TeamField) =>
    edited.has(field) ? undefined : state.fieldErrors?.[field];

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setEdited(new Set());
    startTransition(() => formAction(formData));
  }

  function markEdited(event: FormEvent<HTMLFormElement>) {
    const field = (event.target as HTMLSelectElement).name;
    if (field && !edited.has(field)) setEdited((current) => new Set(current).add(field));
  }

  if (candidates.length === 0) {
    return <p className="muted">Eklenebilecek başka aktif katılımcı yok.</p>;
  }

  const userError = errorFor("user_id");
  const roleError = errorFor("project_role");

  return (
    <form
      onSubmit={handleSubmit}
      onChange={markEdited}
      className="stack"
      style={{
        maxWidth: "40rem",
        ...(focused ? { outline: "2px solid currentColor", outlineOffset: "0.5rem" } : {}),
      }}
      data-focused={focused ? true : undefined}
      noValidate
    >
      <h2>Üye ekle</h2>
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {state.success ? (
        <p role="status" className="muted">
          Üye eklendi.
        </p>
      ) : null}

      <div className="field">
        <label htmlFor="team-new-user">Katılımcı</label>
        <select
          id="team-new-user"
          ref={userSelect}
          name={TEAM_FIELDS.userId}
          defaultValue=""
          aria-invalid={userError ? true : undefined}
          aria-describedby={userError ? "team-new-user-error" : undefined}
          required
        >
          <option value="" disabled>
            Katılımcı seçin
          </option>
          {candidates.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        {userError ? (
          <span id="team-new-user-error" className="field-error">
            {userError}
          </span>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="team-new-role">Proje rolü</label>
        <select
          id="team-new-role"
          name={TEAM_FIELDS.projectRole}
          defaultValue=""
          aria-invalid={roleError ? true : undefined}
          aria-describedby={roleError ? "team-new-role-error" : undefined}
          required
        >
          <option value="" disabled>
            Rol seçin
          </option>
          {roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        {roleError ? (
          <span id="team-new-role-error" className="field-error">
            {roleError}
          </span>
        ) : null}
      </div>

      <button type="submit" disabled={pending}>
        {pending ? "Ekleniyor…" : "Ekibe ekle"}
      </button>
    </form>
  );
}
