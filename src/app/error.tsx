"use client";

import Link from "next/link";
import { Button, buttonClass } from "@/shared/ui/Button";
import { StatusMark } from "./StatusMark";
import styles from "./status.module.css";

/** Beklenmeyen hatalar için son savunma. Beklenen hatalar Result kalıbıyla yönetilir. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className={styles.status}>
      <StatusMark glyph="!" />
      <div className={styles.text}>
        <h1>Bir şeyler ters gitti</h1>
        <p className={styles.lead}>
          Sayfa yüklenirken beklenmeyen bir hata oldu. Tekrar deneyin; sürerse vitrine dönün.
        </p>
      </div>
      <div className={styles.actions}>
        <Button onClick={reset}>Tekrar dene</Button>
        <Link href="/" className={buttonClass({ variant: "secondary" })}>
          Vitrine dön
        </Link>
      </div>
    </section>
  );
}
