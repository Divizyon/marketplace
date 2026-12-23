"use client";

import { Bookmark } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { buttonClass } from "@/shared/ui/Button";
import { forget, remember, usePersonalList, type PersonalProduct } from "../personal-store";
import { useAfterSignIn } from "../useAfterSignIn";
import styles from "./SaveButton.module.css";

/** Kaydeder ve kaydetme sayacına bildirir (T-163); sayaç hatası kaydetmeyi etkilemez. */
function save(product: PersonalProduct) {
  remember("saved", product);
  void fetch("/api/product-save", {
    method: "POST",
    body: JSON.stringify({ slug: product.slug }),
  }).catch(() => undefined);
}

/**
 * Ürünü kişinin "Kaydettiklerin" listesine ekler ya da çıkarır (yalnız bu tarayıcıda). Girişsizde
 * düğme görünür ama listeye yazmaz; basınca girişe, sonra bu ürün sayfasına döner (PO kararı 18 Ara, T-153).
 */
export function SaveButton({ product, signedIn }: { product: PersonalProduct; signedIn: boolean }) {
  const router = useRouter();
  const saved = usePersonalList("saved").some((p) => p.slug === product.slug) && signedIn;
  const reduce = false as boolean;
  // Zaten kayıtlıysa dokunmaz (yalnız ekler, kaldırmaz).
  useAfterSignIn("kaydet", signedIn, () => {
    if (!saved) save(product);
  });
  const toggle = () => {
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(`/showcase/${product.slug}?sonra=kaydet`)}`);
      return;
    }
    if (saved) forget("saved", product.slug);
    else save(product);
  };

  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={toggle}
      className={`${buttonClass({ variant: "secondary" })} ${styles.save}`}
    >
      <motion.span
        key={saved ? "on" : "off"}
        className={styles.icon}
        initial={reduce || !saved ? false : { scale: 0.6 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", bounce: 0.5, duration: 0.45 }}
        aria-hidden
      >
        <Bookmark size={18} strokeWidth={2.2} fill={saved ? "currentColor" : "none"} />
      </motion.span>
      {saved ? "Kaydedildi" : "Kaydet"}
    </button>
  );
}

/**
 * Ürün sayfası açılınca bakılma sayacına bildirir ve girişte ürünü "Son baktıkların" listesinin
 * başına yazar. Girişsizde listeye yazmaz: liste girişsizde görünmez, girişten sonra misafir
 * geçmişi gelmemeli (T-153).
 */
export function RecordVisit({
  product,
  signedIn,
}: {
  product: PersonalProduct;
  signedIn: boolean;
}) {
  const { slug, name, summary, category } = product;
  useEffect(() => {
    if (signedIn) remember("recent", { slug, name, summary, category });
    void fetch("/api/product-view", { method: "POST", body: JSON.stringify({ slug }) }).catch(
      () => undefined,
    );
  }, [slug, name, summary, category, signedIn]);
  return null;
}
