"use client";

import { startTransition, useActionState, useId, useOptimistic } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { PROFILE_SECTIONS, type ProfileSection } from "../schemas";
import type { ProfileSectionState, SetProfileSectionAction } from "../types";

/** Verisi henüz olmayan bölümlerin yardım metni (T-092/T-093, T-059; tasarım onayı 16 Ara). */
export const PENDING_SECTION_HELP =
  "Bu bölüm henüz profilinde görünmüyor. Seçimin kaydedilir, bölüm eklendiğinde uygulanır.";

export const SECTIONS_LEGEND = "Profilimde görünen bölümler";

export const SAVING_TEXT = "Kaydediliyor…";

const SECTION_LABELS: Record<ProfileSection, { label: string; name: string; help?: string }> = {
  show_photo: { label: "Fotoğrafımı göster", name: "Fotoğraf" },
  show_periods: { label: "Dönemlerimi göster", name: "Dönemler", help: PENDING_SECTION_HELP },
  show_badges: { label: "Yetkinlik rozetlerimi göster", name: "Yetkinlik rozetleri" },
  show_collaborators: { label: "Birlikte çalıştıklarımı göster", name: "Birlikte çalıştıkları" },
  show_timeline: {
    label: "Zaman çizelgemi göster",
    name: "Zaman çizelgesi",
    help: PENDING_SECTION_HELP,
  },
};

const INITIAL_STATE: ProfileSectionState = {};

type Sections = Record<ProfileSection, boolean>;

/**
 * Bölüm bazında Göster/Gizle (T-110 · AC-7.2.2-01/04). Tasarım kararıyla (16 Ara) her bölüm bir
 * onay kutusudur: işaretli "Göster", boş "Gizle"; varsayılan işaretli. Beşi "Profilimde görünen
 * bölümler" fieldset'inde toplanır (DESIGN.md · Form alanı).
 * Seçim anında kaydedilir; kayıt sürerken iyimser değer ve "Kaydediliyor…" gösterilir, hata olursa
 * sunucudaki değere döner. Kayıt sürerken kutular `disabled` değil `aria-disabled` olur ve
 * soluklaşmaz: klavye odağı kaybolmaz, ikinci gönderim `save` içinde engellenir.
 */
export function ProfileSectionsForm({
  sections,
  action,
}: {
  sections: Sections;
  action: SetProfileSectionAction;
}) {
  const id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_STATE);
  const [current, setOptimistic] = useOptimistic(
    sections,
    (prev: Sections, next: { section: ProfileSection; visible: boolean }) => ({
      ...prev,
      [next.section]: next.visible,
    }),
  );

  function save(section: ProfileSection, visible: boolean) {
    if (pending || current[section] === visible) return;
    const form_data = new FormData();
    form_data.set("section", section);
    form_data.set("visible", String(visible));
    startTransition(() => {
      setOptimistic({ section, visible });
      submit(form_data);
    });
  }

  const saved_name =
    state.success && !pending && state.section ? SECTION_LABELS[state.section].name : null;

  return (
    <div className={form.form}>
      <fieldset className={form.field}>
        <legend>{SECTIONS_LEGEND}</legend>
        {PROFILE_SECTIONS.map((section) => {
          const { label, help } = SECTION_LABELS[section];
          const checkbox_id = `${id}-${section}`;
          const help_id = `${id}-${section}-help`;
          return (
            <div key={section}>
              <label htmlFor={checkbox_id} className={form.check}>
                <input
                  id={checkbox_id}
                  type="checkbox"
                  name={section}
                  checked={current[section]}
                  aria-disabled={pending}
                  aria-describedby={help ? help_id : undefined}
                  onChange={(event) => save(section, event.target.checked)}
                />
                {label}
              </label>
              {help ? (
                <p id={help_id} className={form.help}>
                  {help}
                </p>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      <p role="status" className={form.help}>
        {pending
          ? SAVING_TEXT
          : saved_name
            ? `Kaydedildi: ${saved_name} bölümü ${state.visible ? "gösterilir" : "gizlenir"}.`
            : null}
      </p>
      {state.error ? <ErrorMessage message={state.error} /> : null}
    </div>
  );
}
