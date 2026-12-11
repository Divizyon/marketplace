"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { MATURITY_LABELS } from "@/shared/product-status";
import { Button } from "@/shared/ui/Button";
import { ChevronDownIcon, InfoIcon } from "@/shared/ui/icons";
import badge from "@/shared/ui/badge.module.css";
import type { SelectionProductItem } from "../types";
import { SelectionProductNote } from "./SelectionProductNote";
import { SelectionProductThumb } from "./SelectionProductThumb";
import styles from "./SelectionProductList.module.css";

type Props = {
  /** `position` sırasıyla seçkideki ürünler. */
  items: readonly SelectionProductItem[];
  /** 0 tabanlı dizinlerle taşıma (ordering.ts · moveProduct). */
  onMove: (from: number, to: number) => void;
  onRemove: (productId: string) => void;
  /** Doğrulanmış not; `null` notu siler. */
  onNoteChange: (productId: string, note: string | null) => void;
};

type Direction = "up" | "down";

/**
 * Seçkideki ürünler (T-065 · AC-4.1.2-04, -05). Sıra iki yolla değişir:
 * - fareyle: satırdaki tutamaçtan sürükle-bırak (tarayıcının yerleşik sürükle-bırakı; paket yok);
 * - klavyeyle: her satırdaki "yukarı taşı" / "aşağı taşı" butonları. Taşımadan sonra odak aynı
 *   ürünün butonunda kalır ve yeni sıra ekran okuyucuya duyurulur.
 * Numaralar her değişimde `position`'dan yeniden çizilir. Notu olan üründe not simgesi gösterilir.
 */
export function SelectionProductList({ items, onMove, onRemove, onNoteChange }: Props) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const pendingFocus = useRef<{ id: string; direction: Direction } | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const index = items.findIndex((item) => item.product.id === target.id);
    // Uca gelen ürünün o yöndeki butonu devre dışıdır; odak öbür butona geçer.
    const atEdge = target.direction === "up" ? index === 0 : index === items.length - 1;
    const direction = atEdge ? (target.direction === "up" ? "down" : "up") : target.direction;
    buttons.current.get(`${target.id}:${direction}`)?.focus();
  }, [items]);

  if (items.length === 0) {
    return <p className={styles.empty}>Seçkide henüz ürün yok. Aşağıdaki listeden ürün ekle.</p>;
  }

  function move(index: number, to: number, direction?: Direction) {
    const item = items[index];
    if (!item || to < 0 || to >= items.length || to === index) return;
    if (direction) pendingFocus.current = { id: item.product.id, direction };
    onMove(index, to);
    setAnnouncement(`${item.product.name} ${to + 1}. sıraya taşındı.`);
  }

  function bindButton(id: string, direction: Direction) {
    return (element: HTMLButtonElement | null) => {
      const key = `${id}:${direction}`;
      if (element) buttons.current.set(key, element);
      else buttons.current.delete(key);
    };
  }

  function handleDragStart(event: DragEvent<HTMLElement>, index: number) {
    setDragIndex(index);
    event.dataTransfer?.setData("text/plain", items[index].product.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  }

  function handleDragOver(event: DragEvent<HTMLLIElement>, index: number) {
    if (dragIndex === null) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    setDropIndex(index);
  }

  function handleDrop(event: DragEvent<HTMLLIElement>, index: number) {
    event.preventDefault();
    if (dragIndex !== null) move(dragIndex, index);
    setDragIndex(null);
    setDropIndex(null);
  }

  function handleDragEnd() {
    setDragIndex(null);
    setDropIndex(null);
  }

  return (
    <>
      <ol className={styles.list} aria-label="Seçkideki ürünler">
        {items.map((item, index) => {
          const { product } = item;
          const editing = editingId === product.id;
          return (
            <li
              key={product.id}
              className={styles.row}
              data-dragging={dragIndex === index || undefined}
              data-drop-target={(dropIndex === index && dragIndex !== index) || undefined}
              onDragOver={(event) => handleDragOver(event, index)}
              onDrop={(event) => handleDrop(event, index)}
            >
              <div className={styles.main}>
                <span
                  className={styles.handle}
                  draggable
                  aria-hidden="true"
                  title="Sürükleyerek taşı"
                  data-testid={`drag-handle-${product.id}`}
                  onDragStart={(event) => handleDragStart(event, index)}
                  onDragEnd={handleDragEnd}
                >
                  ⋮⋮
                </span>
                <span className={styles.position} aria-hidden="true">
                  {item.position}
                </span>
                <SelectionProductThumb name={product.name} coverUrl={product.cover_url} />
                <div className={styles.text}>
                  <span className={styles.name}>
                    <span className="visually_hidden">{item.position}. </span>
                    {product.name}
                  </span>
                  <span className={styles.team}>{product.team_name ?? "Ekip atanmamış"}</span>
                </div>
                <ul className={badge.badges}>
                  {product.maturity ? (
                    <li className={badge.badge}>{MATURITY_LABELS[product.maturity]}</li>
                  ) : null}
                  {item.note ? (
                    <li className={badge.badge} data-testid={`note-mark-${product.id}`}>
                      <InfoIcon size={14} />
                      <span className={styles.note_mark}>Not var</span>
                    </li>
                  ) : null}
                </ul>
                <div className={styles.actions}>
                  <Button
                    variant="icon"
                    ref={bindButton(product.id, "up")}
                    aria-label={`${product.name} ürününü yukarı taşı`}
                    disabled={index === 0}
                    onClick={() => move(index, index - 1, "up")}
                  >
                    <ChevronDownIcon className={styles.up} />
                  </Button>
                  <Button
                    variant="icon"
                    ref={bindButton(product.id, "down")}
                    aria-label={`${product.name} ürününü aşağı taşı`}
                    disabled={index === items.length - 1}
                    onClick={() => move(index, index + 1, "down")}
                  >
                    <ChevronDownIcon />
                  </Button>
                  <Button
                    variant="text"
                    aria-expanded={editing}
                    aria-label={`${product.name} ${item.note ? "notunu düzenle" : "için not ekle"}`}
                    onClick={() => setEditingId(editing ? null : product.id)}
                  >
                    {item.note ? "Notu düzenle" : "Not ekle"}
                  </Button>
                  <Button
                    variant="text"
                    aria-label={`${product.name} ürününü seçkiden çıkar`}
                    onClick={() => {
                      if (editing) setEditingId(null);
                      onRemove(product.id);
                      setAnnouncement(`${product.name} seçkiden çıkarıldı.`);
                    }}
                  >
                    Çıkar
                  </Button>
                </div>
              </div>
              {editing ? (
                <SelectionProductNote
                  productName={product.name}
                  note={item.note}
                  onSave={(note) => {
                    onNoteChange(product.id, note);
                    setEditingId(null);
                  }}
                  onCancel={() => setEditingId(null)}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p role="status" className="visually_hidden">
        {announcement}
      </p>
    </>
  );
}
