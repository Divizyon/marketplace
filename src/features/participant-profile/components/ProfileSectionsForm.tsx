"use client";

import { startTransition, useActionState, useId, useOptimistic, type KeyboardEvent } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import segmented from "@/shared/ui/segmented.module.css";
import { PROFILE_SECTIONS, type ProfileSection } from "../schemas";
import type { ProfileSectionState, SetProfileSectionAction } from "../types";

/** Verisi henüz olmayan bölümlerin yardım metni (T-092/T-093, T-059). */
export const PENDING_SECTION_HELP =
  "Bu bölüm henüz profilinde yok; ayarın kaydedilir, bölüm eklendiğinde uygulanır.";

const SECTION_LABELS: Record<ProfileSection, { label: string; help?: string }> = {
  show_photo: { label: "Fotoğraf" },
  show_periods: { label: "Dönemler", help: PENDING_SECTION_HELP },
  show_badges: { label: "Yetkinlik rozetleri" },
  show_collaborators: { label: "Birlikte çalıştıkları" },
  show_timeline: { label: "Zaman çizelgesi", help: PENDING_SECTION_HELP },
};

const OPTIONS = [
  { visible: true, label: "Göster" },
  { visible: false, label: "Gizle" },
] as const;

const INITIAL_STATE: ProfileSectionState = {};

type Sections = Record<ProfileSection, boolean>;

/**
 * Bölüm bazında Göster/Gizle (T-110 · AC-7.2.2-01/04). Her bölüm Göster | Gizle segment kontrolüdür
 * (radyo grubu: oklar, Home/End). Seçim anında kaydedilir; kayıt sürerken iyimser değer gösterilir,
 * hata olursa sunucudaki değere döner. Kayıt sürerken seçenekler `disabled` değil `aria-disabled`
 * olur: klavye odağı kaybolmaz, ikinci gönderim `save` içinde engellenir.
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

  function onKeyDown(section: ProfileSection, event: KeyboardEvent<HTMLDivElement>) {
    let next: boolean;
    if (event.key === "Home") next = true;
    else if (event.key === "End") next = false;
    else if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key))
      next = !current[section];
    else return;
    event.preventDefault();
    if (pending) return;
    save(section, next);
    event.currentTarget
      .querySelectorAll<HTMLButtonElement>('[role="radio"]')
      [next ? 0 : 1]?.focus();
  }

  const saved_label =
    state.success && !pending && state.section ? SECTION_LABELS[state.section].label : null;

  return (
    <div className={form.form}>
      {PROFILE_SECTIONS.map((section) => {
        const { label, help } = SECTION_LABELS[section];
        const label_id = `${id}-${section}-label`;
        const help_id = `${id}-${section}-help`;
        return (
          <div key={section} className={form.field}>
            <span id={label_id} className={form.label}>
              {label}
            </span>
            <div
              role="radiogroup"
              aria-labelledby={label_id}
              aria-describedby={help ? help_id : undefined}
              className={segmented.segmented}
              onKeyDown={(event) => onKeyDown(section, event)}
            >
              {OPTIONS.map((option) => {
                const checked = current[section] === option.visible;
                return (
                  <button
                    key={option.label}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    tabIndex={checked ? 0 : -1}
                    aria-disabled={pending}
                    className={segmented.option}
                    onClick={() => save(section, option.visible)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {help ? (
              <p id={help_id} className={form.help}>
                {help}
              </p>
            ) : null}
          </div>
        );
      })}
      <p role="status" className={form.help}>
        {saved_label
          ? `Kaydedildi: ${saved_label} bölümü ${state.visible ? "gösterilir" : "gizlenir"}.`
          : null}
      </p>
      {state.error ? <ErrorMessage message={state.error} /> : null}
    </div>
  );
}
