"use client";

import { useSyncExternalStore } from "react";

/**
 * Ziyaretçinin kendi tarayıcısında tuttuğu iki kısa liste: kaydettiği ürünler ve son baktığı
 * ürünler. Sunucuya gitmez, hesap gerektirmez. Kapak adresi saklanmaz (imzalı adresler süresi
 * dolunca kırılır); ikonlar liste açılınca sunucudan istenir (personal-actions).
 */
export type PersonalProduct = { slug: string; name: string; summary: string; category: string };
export type PersonalList = "saved" | "recent";

const KEYS: Record<PersonalList, string> = { saved: "dvz:saved", recent: "dvz:recent" };
const LIMITS: Record<PersonalList, number> = { saved: 30, recent: 12 };
const EMPTY: readonly PersonalProduct[] = [];
const EVENT = "dvz:personal";

const cache = new Map<string, { raw: string | null; value: readonly PersonalProduct[] }>();

function isProduct(value: unknown): value is PersonalProduct {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.slug === "string" &&
    typeof v.name === "string" &&
    typeof v.summary === "string" &&
    typeof v.category === "string"
  );
}

function read(list: PersonalList): readonly PersonalProduct[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEYS[list]);
  } catch {
    return EMPTY;
  }
  const hit = cache.get(list);
  if (hit && hit.raw === raw) return hit.value;
  let value: readonly PersonalProduct[] = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) value = parsed.filter(isProduct).slice(0, LIMITS[list]);
  } catch {
    value = EMPTY;
  }
  cache.set(list, { raw, value });
  return value;
}

function write(list: PersonalList, items: readonly PersonalProduct[]) {
  try {
    window.localStorage.setItem(KEYS[list], JSON.stringify(items.slice(0, LIMITS[list])));
  } catch {
    // Gizli sekme ya da dolu depo: liste bu oturumda tutulamaz, sayfa çalışmaya devam eder.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function usePersonalList(list: PersonalList): readonly PersonalProduct[] {
  return useSyncExternalStore(
    subscribe,
    () => read(list),
    () => EMPTY,
  );
}

/** Ürünü listenin başına koyar; aynı ürün listede bir kez bulunur. */
export function remember(list: PersonalList, product: PersonalProduct) {
  write(list, [product, ...read(list).filter((p) => p.slug !== product.slug)]);
}

export function forget(list: PersonalList, slug: string) {
  write(
    list,
    read(list).filter((p) => p.slug !== slug),
  );
}
