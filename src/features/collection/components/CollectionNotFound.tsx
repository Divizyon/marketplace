import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonClass } from "@/shared/ui/Button";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import layout from "@/shared/ui/layout.module.css";
import { PUBLIC_COLLECTION_PATH } from "../paths";
import { list_other_collections } from "../public-queries";
import styles from "./CollectionNotFound.module.css";

/** Kapalı, taslak, tarih aralığı dışındaki ve olmayan koleksiyonun ekranı; neden ayırt edilmez. */
export function CollectionNotFound() {
  return (
    <section className={styles.status}>
      <h1>Koleksiyon bulunamadı</h1>
      <p className={styles.lead}>Bu koleksiyon yayında değil ya da adresi yanlış.</p>
      <Link href="/" className={buttonClass()}>
        Vitrine dön
      </Link>
      <Suspense fallback={<LoadingBlock label="Koleksiyonlar yükleniyor…" />}>
        <OtherCollections />
      </Suspense>
    </section>
  );
}

/** Okunamazsa ya da yayında koleksiyon yoksa bölüm çizilmez. */
export async function OtherCollections() {
  // Veritabanı yavaşken build düşmesin: veri build'de değil, istekte okunur.
  await connection();
  const others = await list_other_collections();
  if (!others.ok || others.data.length === 0) return null;
  return (
    <nav aria-labelledby="other-collections-title" className={styles.others}>
      <h2 id="other-collections-title">Diğer koleksiyonlar</h2>
      <ul className={`${layout.plain_list} ${styles.pills}`}>
        {others.data.map(({ slug, title }) => (
          <li key={slug}>
            <Link href={PUBLIC_COLLECTION_PATH(slug)} className={styles.pill}>
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
