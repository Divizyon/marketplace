"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { avatarMix, initials } from "../avatar";
import styles from "./ProfileAvatar.module.css";

type Props = {
  user_id: string;
  name: string;
  surname: string;
  /** İmzalı fotoğraf adresi; yoksa baş harfler çizilir. */
  src: string | null;
  /** `large` profil başlığı (48px), `small` kişi kartı (34px). DESIGN.md · Avatar ve katılımcı. */
  size?: "large" | "small";
};

/**
 * Profil avatarı (T-111 · AC-7.1.1-01, T-113 · AC-7.1.3-03): fotoğraf varsa fotoğraf, yoksa baş
 * harfler. İmzalı adresin süresi dolarsa ya da dosya silinmişse baş harflere döner (`CoverImage`
 * kalıbı). Ad yanında yazılı olduğu için avatar süstür (`aria-hidden`).
 */
export function ProfileAvatar({ user_id, name, surname, src, size = "large" }: Props) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  return (
    <span
      className={`${styles.avatar} ${styles[size]}`}
      aria-hidden="true"
      style={{ "--avatar-mix": avatarMix(user_id) } as CSSProperties}
    >
      {src && !failed ? (
        // İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          src={src}
          alt=""
          loading="lazy"
          className={styles.photo}
          data-testid="profile-photo"
          onError={() => setFailed(true)}
        />
      ) : (
        initials(name, surname)
      )}
    </span>
  );
}
