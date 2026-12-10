"use client";

import { useSyncExternalStore, type KeyboardEvent } from "react";
import styles from "./segmented.module.css";
import { THEME_STORAGE_KEY } from "./theme";

type ThemeChoice = "system" | "light" | "dark";

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Sistem" },
  { value: "light", label: "Açık" },
  { value: "dark", label: "Koyu" },
];

const THEME_EVENT = "marketplace-theme-change";

function readChoice(): ThemeChoice {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : "system";
}

function subscribe(onChange: () => void) {
  // Sayfada birden fazla seçici olabilir (Profilim menüsü, alt bilgi); hepsi aynı seçimi gösterir.
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // localStorage kapalıysa tema yalnızca bu sayfada uygulanır.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

const KEY_STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * Tema seçici: Sistem / Açık / Koyu (DESIGN.md · Tema). Radyo grubu klavye düzeniyle çalışır:
 * Tab grubun seçili seçeneğine gelir, oklar ve Home/End seçimi değiştirip odağı taşır.
 */
export function ThemeSwitcher({ className }: { className?: string }) {
  // Sunucuda seçim bilinmez; "Sistem" gösterilir, istemcide gerçek seçimle güncellenir.
  const choice = useSyncExternalStore(subscribe, readChoice, () => "system" as ThemeChoice);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = OPTIONS.findIndex((o) => o.value === choice);
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = OPTIONS.length - 1;
    else if (event.key in KEY_STEP)
      next = (current + KEY_STEP[event.key] + OPTIONS.length) % OPTIONS.length;
    else return;
    event.preventDefault();
    applyTheme(OPTIONS[next].value);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label="Tema"
      className={[styles.segmented, className].filter(Boolean).join(" ")}
      onKeyDown={onKeyDown}
    >
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={choice === o.value}
          tabIndex={choice === o.value ? 0 : -1}
          className={styles.option}
          onClick={() => applyTheme(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
