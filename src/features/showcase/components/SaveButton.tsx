"use client";

import { Heart } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { buttonClass } from "@/shared/ui/Button";
import { forget, remember, usePersonalList, type PersonalProduct } from "../personal-store";
import styles from "./SaveButton.module.css";

/** Ürünü ziyaretçinin "Kaydettiklerin" listesine ekler ya da çıkarır (yalnız bu tarayıcıda). */
export function SaveButton({ product }: { product: PersonalProduct }) {
  const saved = usePersonalList("saved").some((p) => p.slug === product.slug);
  const reduce = useReducedMotion();

  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => (saved ? forget("saved", product.slug) : remember("saved", product))}
      className={`${buttonClass({ variant: "secondary" })} ${styles.save}`}
    >
      <motion.span
        key={saved ? "on" : "off"}
        className={styles.heart}
        initial={reduce || !saved ? false : { scale: 0.6 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", bounce: 0.5, duration: 0.45 }}
        aria-hidden
      >
        <Heart size={18} strokeWidth={2.2} fill={saved ? "currentColor" : "none"} />
      </motion.span>
      {saved ? "Kaydedildi" : "Kaydet"}
    </button>
  );
}

/** Ürün sayfası açılınca ürünü "Son baktıkların" listesinin başına yazar. */
export function RecordVisit({ product }: { product: PersonalProduct }) {
  const { slug, name, summary, category } = product;
  useEffect(() => {
    remember("recent", { slug, name, summary, category });
    void fetch("/api/product-view", { method: "POST", body: JSON.stringify({ slug }) }).catch(
      () => undefined,
    );
  }, [slug, name, summary, category]);
  return null;
}
