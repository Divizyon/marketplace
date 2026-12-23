"use client";

import { useEffect, useState } from "react";
import styles from "./LoginMascot.module.css";

type Pose = "notr" | "merakli" | "gozkapali";

const POSES: Pose[] = ["notr", "merakli", "gozkapali"];
const POSE_BY_FIELD: Record<string, Pose> = { email: "merakli", password: "gozkapali" };

function poseOf(el: EventTarget | null): Pose {
  return (el instanceof HTMLInputElement && POSE_BY_FIELD[el.name]) || "notr";
}

/**
 * Giriş ekranı maskotu: odak e-postadayken meraklı bakar, şifredeyken gözlerini kapatır, aksi halde nötr.
 * Üç poz üst üste durur, geçiş opaklık ile yumuşar (süs olduğu için ekran okuyucudan gizli).
 */
export function LoginMascot() {
  const [pose, setPose] = useState<Pose>("notr");

  useEffect(() => {
    const onIn = (e: FocusEvent) => setPose(poseOf(e.target));
    // Alandan alana geçişte araya "nötr" girip titremesin.
    const onOut = (e: FocusEvent) => setPose(poseOf(e.relatedTarget));
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  return (
    <div className={styles.mascot} aria-hidden="true">
      {POSES.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={p}
          src={`/brand/maskot-${p}.webp`}
          alt=""
          width={720}
          height={960}
          className={styles.pose}
          data-active={pose === p || undefined}
        />
      ))}
    </div>
  );
}
