import Link from "next/link";
import { formatDate } from "@/shared/format";
import { istanbulToday } from "@/shared/sprints/types";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import ui from "@/shared/ui/layout.module.css";
import { ShowMore } from "@/shared/ui/ShowMore";
import table from "@/shared/ui/table.module.css";
import { COLLECTION_PATH, COLLECTIONS_PATH } from "../paths";
import { collection_phase, schedule_text } from "../schedule";
import {
  COLLECTION_KIND_LABELS,
  COLLECTION_RULE_EMPTY,
  COLLECTION_STATUS_LABELS,
  type CollectionListItem,
  type CollectionPublication,
} from "../types";

type Props = {
  items: readonly CollectionListItem[];
  /** Durum ya da tür seçili mi (boş sonuç mesajını belirler). */
  filtered: boolean;
  /** Adresteki arama metni; sonuç yoksa mesajda gösterilir. */
  q?: string;
};

const format_count = (count: number | null) => count?.toLocaleString("tr-TR") ?? "—";

/** Koleksiyon yönetim listesi (AC-8.1.4-04). Sıra sunucudan gelir: son işlem gören önce. */
export function CollectionList({ items, filtered, q }: Props) {
  if (items.length === 0) {
    return filtered ? (
      <div className={ui.row} role="status">
        <p className={ui.muted}>
          {q
            ? `“${q}” için sonuç bulunamadı.`
            : "Bu filtrelere uyan koleksiyon yok. Filtreleri temizleyip tekrar dene."}
        </p>
        <Link href={COLLECTIONS_PATH} className={buttonClass({ variant: "text" })}>
          Filtreleri temizle
        </Link>
      </div>
    ) : (
      <p className={ui.muted}>Henüz koleksiyon yok. İlk koleksiyonunu oluştur.</p>
    );
  }
  const today = istanbulToday();
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <caption className="visually_hidden">Koleksiyonlar, son güncellenen önce</caption>
        <thead>
          <tr>
            <th scope="col">Başlık</th>
            <th scope="col">Tür</th>
            <th scope="col">Durum</th>
            <th scope="col">Ürün sayısı</th>
            <th scope="col">Görüntülenme</th>
            <th scope="col">Son güncellenme</th>
          </tr>
        </thead>
        <tbody>
          <ShowMore as="tr" colSpan={6} noun="koleksiyon">
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <Link href={COLLECTION_PATH(item.id)}>{item.title}</Link>
                </td>
                <td>{COLLECTION_KIND_LABELS[item.kind]}</td>
                <td>
                  <ul className={badge.badges}>
                    <li className={badge.badge}>{COLLECTION_STATUS_LABELS[item.status]}</li>
                    <CollectionPublicationBadges collection={item} today={today} />
                    {item.status === "published" && item.rule_match_count === 0 ? (
                      <li className={`${badge.badge} ${badge.danger}`}>{COLLECTION_RULE_EMPTY}</li>
                    ) : null}
                  </ul>
                </td>
                <td>{format_count(item.product_count)}</td>
                <td>{format_count(item.view_count)}</td>
                <td>{formatDate(item.last_activity_at)}</td>
              </tr>
            ))}
          </ShowMore>
        </tbody>
      </table>
    </div>
  );
}

/** Rozet listesinin tarih ve "Öne çıkan" satırları; liste ve düzenleme ekranı kullanır. */
export function CollectionPublicationBadges({
  collection,
  today,
}: {
  collection: CollectionPublication;
  today: string;
}) {
  const schedule = schedule_text(collection, today);
  const expired = collection_phase(collection, today) === "expired";
  return (
    <>
      {schedule ? (
        <li className={expired ? `${badge.badge} ${badge.danger}` : badge.badge}>{schedule}</li>
      ) : null}
      {collection.is_featured ? (
        <li className={`${badge.badge} ${badge.accent}`}>Öne çıkan</li>
      ) : null}
    </>
  );
}
