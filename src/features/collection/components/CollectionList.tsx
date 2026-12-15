import Link from "next/link";
import { formatDate } from "@/shared/format";
import badge from "@/shared/ui/badge.module.css";
import ui from "@/shared/ui/layout.module.css";
import table from "@/shared/ui/table.module.css";
import { COLLECTION_PATH } from "../paths";
import {
  COLLECTION_KIND_LABELS,
  COLLECTION_STATUS_LABELS,
  type CollectionListItem,
} from "../types";

/** Koleksiyonlara giriş listesi (T-125). Filtreler, ürün ve görüntülenme sayısı T-128'de. */
export function CollectionList({ items }: { items: readonly CollectionListItem[] }) {
  if (items.length === 0) {
    return <p className={ui.muted}>Henüz koleksiyon yok. İlk koleksiyonunu oluştur.</p>;
  }
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <caption className="visually_hidden">Koleksiyonlar, son güncellenen önce</caption>
        <thead>
          <tr>
            <th scope="col">Başlık</th>
            <th scope="col">Tür</th>
            <th scope="col">Durum</th>
            <th scope="col">Son güncellenme</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <Link href={COLLECTION_PATH(item.id)}>{item.title}</Link>
              </td>
              <td>{COLLECTION_KIND_LABELS[item.kind]}</td>
              <td>
                <span className={badge.badge}>{COLLECTION_STATUS_LABELS[item.status]}</span>
              </td>
              <td>{formatDate(item.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
