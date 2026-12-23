"use client";

import { ThumbsUp } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClass } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import { setProductLike } from "../like-actions";
import { useAfterSignIn } from "../useAfterSignIn";
import styles from "./LikeButton.module.css";

/**
 * Ürün sayfasındaki "Beğen" düğmesi (T-152). Kaydet'in solunda, aynı ikincil düğme; ikon başparmak
 * (yer imi Kaydet'indir). Basılıyken "Beğendin", amber metin ve dolu ikon. Girişsizde düğme görünür ama
 * yazmaz: girişe, sonra bu ürün sayfasına döner (SaveButton kalıbı). Değişiklik iyimserdir: düğme
 * hemen döner, sunucu reddederse eski haline gelir ve hata kutusu çıkar. Başarıda sayfa yenilenir,
 * bilgi şeridindeki sayı güncellenir.
 */
export function LikeButton({
  productId,
  slug,
  signedIn,
  liked: initialLiked,
}: {
  productId: string;
  slug: string;
  signedIn: boolean;
  liked: boolean;
}) {
  const router = useRouter();
  const [liked, setLiked] = useState(initialLiked && signedIn);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const apply = (next: boolean) => {
    setLiked(next);
    setError(null);
    start(async () => {
      const result = await setProductLike(productId, next);
      if (!result.ok) {
        setLiked(!next);
        setError(result.error);
        return;
      }
      router.refresh();
    });
  };

  // Girişten dönünce yalnız "beğenildi" yapar; zaten beğenilmişse dokunmaz, geri almaz.
  useAfterSignIn("begen", signedIn, () => {
    if (!liked) apply(true);
  });

  const toggle = () => {
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(`/showcase/${slug}?sonra=begen`)}`);
      return;
    }
    if (pending) return;
    apply(!liked);
  };

  return (
    <>
      <button
        type="button"
        aria-pressed={liked}
        onClick={toggle}
        className={`${buttonClass({ variant: "secondary" })} ${styles.like}`}
      >
        <motion.span
          key={liked ? "on" : "off"}
          className={styles.icon}
          initial={liked ? { scale: 0.6 } : false}
          animate={{ scale: 1 }}
          transition={{ type: "spring", bounce: 0.5, duration: 0.45 }}
          aria-hidden
        >
          <ThumbsUp size={18} strokeWidth={2.2} fill={liked ? "currentColor" : "none"} />
        </motion.span>
        {liked ? "Beğendin" : "Beğen"}
      </button>
      {error ? (
        <Notice tone="error" className={styles.error}>
          {error}
        </Notice>
      ) : null}
    </>
  );
}
