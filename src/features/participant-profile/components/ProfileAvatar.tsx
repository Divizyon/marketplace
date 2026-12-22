"use client";

import { useEffect, useRef, useState } from "react";
import { RobotAvatar } from "@/shared/participant-profile/RobotAvatar";
import styles from "./ProfileAvatar.module.css";

type Props = {
  user_id: string;
  /** İmzalı fotoğraf adresi; yoksa robot avatar çizilir. */
  src: string | null;
  /** `large` profil başlığı (144px, mobilde 104px), `small` kişi kartı (44px). */
  size?: "large" | "small";
};

/**
 * Profil avatarı (T-111 · AC-7.1.1-02, T-113 · AC-7.1.3-03): fotoğraf varsa fotoğraf, yoksa
 * robot (T-197). İmzalı adresin süresi dolarsa ya da dosya silinmişse robota döner (`CoverImage`
 * kalıbı). Ad yanında yazılı olduğu için avatar süstür (`aria-hidden`).
 */
export function ProfileAvatar({ user_id, src, size = "large" }: Props) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  return (
    <span className={`${styles.avatar} ${styles[size]}`} aria-hidden="true">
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
        <RobotAvatar user_id={user_id} />
      )}
    </span>
  );
}
