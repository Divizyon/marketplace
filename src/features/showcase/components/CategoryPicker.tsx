"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useDisclosure } from "@/shared/ui/useDisclosure";
import { groupByUnit } from "@/shared/units/units";
import styles from "./CategoryPicker.module.css";

type Category = { value: string; label: string; unit?: string | null };

const ALL_LABEL = "Tüm kategoriler";
const lower = (text: string) => text.toLocaleLowerCase("tr");

/**
 * Kategori seçici (DESIGN.md · Top listeler): düğme aramalı bir panel açar; kategoriler birim
 * başlıklarıyla gruplu. Odak arama kutusunda kalır, satırlar `aria-activedescendant` ile gezilir.
 * Boş değer "Tüm kategoriler" demektir.
 */
export function CategoryPicker({
  categories,
  value,
  on_select,
}: {
  categories: readonly Category[];
  value: string;
  on_select: (value: string) => void;
}) {
  const { open, close, rootRef, buttonProps, panelProps } = useDisclosure();
  const current = categories.find((category) => category.value === value)?.label ?? ALL_LABEL;
  return (
    <div ref={rootRef} className={styles.root} data-category-picker>
      <button
        {...buttonProps}
        className={styles.trigger}
        aria-label={`Kategori: ${current}`}
        aria-haspopup="dialog"
      >
        <span className={styles.trigger_label}>{current}</span>
        <ChevronDown className={styles.chevron} size={16} aria-hidden />
      </button>
      <div {...panelProps} className={styles.panel}>
        {open ? (
          <PickerBody
            categories={categories}
            value={value}
            on_pick={(picked) => {
              close(true);
              on_select(picked);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

type Row =
  | { kind: "group"; label: string }
  | { kind: "option"; value: string; label: string; index: number };

/** Gruplu satır listesi; seçenek sırası (`index`) klavye gezintisinin sırasıdır. */
function build_rows(matches: readonly Category[], with_all: boolean): Row[] {
  const rows: Row[] = [];
  let index = 0;
  if (with_all) rows.push({ kind: "option", value: "", label: ALL_LABEL, index: index++ });
  for (const group of groupByUnit(matches.map((c) => ({ ...c, unit: c.unit ?? null })))) {
    if (group.label) rows.push({ kind: "group", label: group.label });
    for (const item of group.items) {
      rows.push({ kind: "option", value: item.value, label: item.label, index: index++ });
    }
  }
  return rows;
}

function PickerBody({
  categories,
  value,
  on_pick,
}: {
  categories: readonly Category[];
  value: string;
  on_pick: (value: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  // Açılışta etkin satır seçili kategoridir; yoksa "Tüm kategoriler".
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      build_rows(categories, true)
        .filter((row) => row.kind === "option")
        .findIndex((row) => row.value === value),
    ),
  );
  const term = lower(query.trim());
  const matches = term ? categories.filter((c) => lower(c.label).includes(term)) : categories;
  const rows = build_rows(matches, !term);
  const options = rows.filter((row) => row.kind === "option");
  const option_id = (index: number) => `${id}-option-${index}`;

  useEffect(() => {
    document.getElementById(option_id(active))?.scrollIntoView?.({ block: "nearest" });
    // option_id yalnız id'ye bağlıdır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, id]);

  function on_key_down(event: React.KeyboardEvent<HTMLInputElement>) {
    const last = options.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const picked = options[active];
      if (picked) on_pick(picked.value);
    }
  }

  return (
    <>
      <div className={styles.search}>
        <input
          type="text"
          role="combobox"
          aria-label="Kategori ara"
          aria-expanded
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={options.length ? option_id(active) : undefined}
          placeholder="Kategori ara"
          autoComplete="off"
          autoFocus
          className={styles.input}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={on_key_down}
        />
      </div>
      <div id={`${id}-list`} role="listbox" aria-label="Kategori" className={styles.list}>
        {rows.map((row) =>
          row.kind === "group" ? (
            <div key={`group-${row.label}`} role="presentation" className={styles.group}>
              {row.label}
            </div>
          ) : (
            <div
              key={row.value || "all"}
              id={option_id(row.index)}
              role="option"
              aria-selected={row.value === value}
              data-active={row.index === active ? "" : undefined}
              className={styles.option}
              onMouseMove={() => setActive(row.index)}
              onClick={() => on_pick(row.value)}
            >
              <span>{row.label}</span>
              {row.value === value ? <Check size={16} aria-hidden /> : null}
            </div>
          ),
        )}
      </div>
      <p role="status" className={styles.count}>
        {matches.length ? `${matches.length} kategori` : "Eşleşen kategori yok"}
      </p>
    </>
  );
}
