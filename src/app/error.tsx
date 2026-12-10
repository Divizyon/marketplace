"use client";

import { Button } from "@/shared/ui/Button";
import styles from "./status.module.css";

/** Beklenmeyen hatalar için son savunma. Beklenen hatalar Result kalıbıyla yönetilir. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className={styles.status}>
      <h1>Bir şeyler ters gitti</h1>
      <div>
        <Button onClick={reset}>Tekrar dene</Button>
      </div>
    </section>
  );
}
