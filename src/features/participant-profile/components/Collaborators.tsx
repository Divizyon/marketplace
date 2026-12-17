import Link from "next/link";
import { type Collaborator, sharedProductsText } from "../collaborators";
import { participantProfilePath } from "../paths";
import { ProfileAvatar } from "./ProfileAvatar";
import styles from "./Collaborators.module.css";

/**
 * "Birlikte çalıştıkları" (T-113 · AC-7.1.3-03). Görünümün sırasıyla en fazla 8 kişi; kart
 * fotoğraf (yoksa baş harfler), ad soyad ve ortak ürün sayısını gösterir, kişinin profiline gider.
 * Kişi yoksa bölüm başlığıyla birlikte çizilmez.
 *
 * Tasarımcı kararı (17 Ara): ürün detayındaki katılımcı kartı kalıbı (DESIGN.md · Avatar ve
 * katılımcı), rolün yerinde ortak ürün sayısı; kart profile giden bağlantıdır, popup açmaz.
 * Pasif katılımcılar görünümde süzülür (divizyon-veri #282).
 */
export function Collaborators({ people }: { people: readonly Collaborator[] }) {
  if (people.length === 0) return null;

  return (
    <section aria-labelledby="profile-collaborators-title" className={styles.section}>
      <h2 id="profile-collaborators-title">Birlikte çalıştıkları</h2>
      <ul className={styles.list}>
        {people.map((person) => {
          const full_name = `${person.name} ${person.surname}`.trim();
          return (
            <li key={person.user_id}>
              <Link href={participantProfilePath(person.user_id)} className={styles.card}>
                <ProfileAvatar
                  user_id={person.user_id}
                  name={person.name}
                  surname={person.surname}
                  src={person.photo_url}
                  size="small"
                />
                <span className={styles.text}>
                  <span className={styles.name}>{full_name}</span>
                  <span className={styles.count}>
                    {sharedProductsText(person.shared_product_count)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
