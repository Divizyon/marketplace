"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { MATURITY_LABELS } from "@/shared/product-status";
import { Button } from "@/shared/ui/Button";
import { ChevronDownIcon } from "@/shared/ui/icons";
import badge from "@/shared/ui/badge.module.css";
import type { CollectionProduct } from "../types";
import { CollectionNoteEditor } from "./CollectionNoteEditor";
import { CollectionProductThumb } from "./CollectionProductThumb";
import styles from "./CollectionProductList.module.css";

type Direction = "up" | "down";

type Props = {
  /** Koleksiyon sırasıyla. */
  items: readonly CollectionProduct[];
  empty_text: string;
  /** Verilmezse liste salt okunurdur (Sprint, Dönem). Dizinler 0 tabanlıdır. */
  editing?: {
    /** İşlem sürerken yeni taşıma ve çıkarma başlatılmaz. */
    busy: boolean;
    onMove: (from: number, to: number) => void;
    onRemove: (product: CollectionProduct) => void;
  };
  /** Küratör notunu kaydeder (AC-8.1.3-02); hata metni ya da `null` döner. */
  onSaveNote: (product: CollectionProduct, note: string) => Promise<string | null>;
};

/**
 * Koleksiyondaki ürünler (AC-8.1.1-02, -03). Sıra fareyle tutamaçtan sürükleyerek (tarayıcının
 * yerleşik sürükle-bırakı) ya da satırdaki yukarı/aşağı butonlarıyla değişir; taşımadan sonra odak
 * aynı ürünün butonunda kalır ve yeni sıra ekran okuyucuya duyurulur.
 * features/selection'daki listenin kardeşidir; feature'lar arası import yasak.
 */
export function CollectionProductList({ items, empty_text, editing, onSaveNote }: Props) {
  const [drag_index, setDragIndex] = useState<number | null>(null);
  const [drop_index, setDropIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const pending_focus = useRef<{ id: string; direction: Direction } | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const busy = editing?.busy ?? false;

  useEffect(() => {
    const target = pending_focus.current;
    // İşlem sürerken butonlar kilitlidir ve odak alamaz.
    if (!target || busy) return;
    pending_focus.current = null;
    const index = items.findIndex((item) => item.id === target.id);
    // Uca gelen ürünün o yöndeki butonu kapalıdır; odak öbür butona geçer.
    const at_edge = target.direction === "up" ? index === 0 : index === items.length - 1;
    const direction = at_edge ? (target.direction === "up" ? "down" : "up") : target.direction;
    buttons.current.get(`${target.id}:${direction}`)?.focus();
  }, [items, busy]);

  if (items.length === 0) return <p className={styles.empty}>{empty_text}</p>;

  function move(from: number, to: number, direction?: Direction) {
    const item = items[from];
    if (!editing || busy || !item || to < 0 || to >= items.length || to === from) return;
    if (direction) pending_focus.current = { id: item.id, direction };
    editing.onMove(from, to);
    setAnnouncement(`${item.name} ${to + 1}. sıraya taşındı.`);
  }

  function bind_button(id: string, direction: Direction) {
    return (element: HTMLButtonElement | null) => {
      if (element) buttons.current.set(`${id}:${direction}`, element);
      else buttons.current.delete(`${id}:${direction}`);
    };
  }

  function handle_drag_start(event: DragEvent<HTMLElement>, index: number) {
    setDragIndex(index);
    event.dataTransfer?.setData("text/plain", items[index].id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  }

  function handle_drag_over(event: DragEvent<HTMLLIElement>, index: number) {
    if (drag_index === null) return;
    event.preventDefault();
    setDropIndex(index);
  }

  function end_drag() {
    setDragIndex(null);
    setDropIndex(null);
  }

  function handle_drop(event: DragEvent<HTMLLIElement>, index: number) {
    event.preventDefault();
    if (drag_index !== null) move(drag_index, index);
    end_drag();
  }

  return (
    <>
      <ol className={styles.list} aria-label="Koleksiyondaki ürünler" aria-busy={busy || undefined}>
        {items.map((item, index) => (
          <li
            key={item.id}
            className={styles.row}
            data-dragging={drag_index === index || undefined}
            data-drop-target={(drop_index === index && drag_index !== index) || undefined}
            onDragOver={editing ? (event) => handle_drag_over(event, index) : undefined}
            onDrop={editing ? (event) => handle_drop(event, index) : undefined}
          >
            <div className={styles.main}>
              {editing ? (
                <span
                  className={styles.handle}
                  draggable={!busy}
                  aria-hidden="true"
                  title="Sürükleyerek taşı"
                  data-testid={`drag-handle-${item.id}`}
                  onDragStart={(event) => handle_drag_start(event, index)}
                  onDragEnd={end_drag}
                >
                  ⋮⋮
                </span>
              ) : null}
              <span className={styles.position} aria-hidden="true">
                {index + 1}
              </span>
              <CollectionProductThumb name={item.name} coverUrl={item.cover_url} />
              <div className={styles.text}>
                <span className={styles.name}>{item.name}</span>
                <span className={styles.team}>{item.team_name ?? "Ekip atanmamış"}</span>
              </div>
              <ul className={badge.badges}>
                {item.maturity ? (
                  <li className={badge.badge}>{MATURITY_LABELS[item.maturity]}</li>
                ) : null}
                {item.archived ? <li className={badge.badge}>Arşiv</li> : null}
              </ul>
              {editing ? (
                <div className={styles.actions}>
                  <Button
                    variant="icon"
                    ref={bind_button(item.id, "up")}
                    aria-label={`${item.name} ürününü yukarı taşı`}
                    disabled={busy || index === 0}
                    onClick={() => move(index, index - 1, "up")}
                  >
                    <ChevronDownIcon className={styles.up} />
                  </Button>
                  <Button
                    variant="icon"
                    ref={bind_button(item.id, "down")}
                    aria-label={`${item.name} ürününü aşağı taşı`}
                    disabled={busy || index === items.length - 1}
                    onClick={() => move(index, index + 1, "down")}
                  >
                    <ChevronDownIcon />
                  </Button>
                  <Button
                    variant="text"
                    aria-label={`${item.name} ürününü koleksiyondan çıkar`}
                    disabled={busy}
                    onClick={() => editing.onRemove(item)}
                  >
                    Çıkar
                  </Button>
                </div>
              ) : null}
            </div>
            <CollectionNoteEditor product={item} busy={busy} onSave={onSaveNote} />
          </li>
        ))}
      </ol>
      <p role="status" className="visually_hidden">
        {announcement}
      </p>
    </>
  );
}
