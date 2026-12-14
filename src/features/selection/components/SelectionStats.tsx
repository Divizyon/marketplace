import layout from "@/shared/ui/layout.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import table from "@/shared/ui/table.module.css";
import { SELECTION_STATS_CSV_PATH } from "../paths";
import { get_access_stats } from "../stats";
import styles from "./SelectionStats.module.css";

const number = new Intl.NumberFormat("tr-TR");

/**
 * Seçki detayındaki erişim istatistikleri (US-4.3.3). Sunucu bileşeni; seçki detayında
 * `<Suspense><SelectionStats selection_id={…} /></Suspense>` olarak kullanılır.
 * "Etkinlik öncesi" sütunu ekranda yalnızca sıfırdan büyükse görünür; CSV'de her zaman vardır.
 */
export async function SelectionStats({ selection_id }: { selection_id: string }) {
  const result = await get_access_stats(selection_id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (!result.data) return null;
  const { rows } = result.data;
  const opened = rows.some((r) => r.total > 0);
  const before = rows.some((r) => r.before_event > 0);

  return (
    <section aria-labelledby="selection-stats" className={layout.stack}>
      <div className={styles.header}>
        <h2 id="selection-stats" className={styles.title}>
          Erişim istatistikleri
        </h2>
        {opened ? (
          <a className={styles.download} href={SELECTION_STATS_CSV_PATH(selection_id)} download>
            CSV indir
          </a>
        ) : null}
      </div>
      {opened ? (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Ürün</th>
                <th scope="col" className={styles.num}>
                  QR
                </th>
                <th scope="col" className={styles.num}>
                  Kısa bağlantı
                </th>
                <th scope="col" className={styles.num}>
                  Seçki sayfası
                </th>
                <th scope="col" className={styles.num}>
                  Toplam
                </th>
                {before ? (
                  <th scope="col" className={styles.num}>
                    Etkinlik öncesi
                  </th>
                ) : null}
                <th scope="col" className={styles.num}>
                  Etkinlik günü
                </th>
                <th scope="col" className={styles.num}>
                  Etkinlik sonrası
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.product_id ?? "selection-page"}>
                  <th scope="row" className={row.product_id ? undefined : layout.muted}>
                    {row.name}
                  </th>
                  <td className={styles.num}>{number.format(row.qr)}</td>
                  <td className={styles.num}>{number.format(row.short_link)}</td>
                  <td className={styles.num}>{number.format(row.selection_page)}</td>
                  <td className={styles.num}>{number.format(row.total)}</td>
                  {before ? (
                    <td className={styles.num}>{number.format(row.before_event)}</td>
                  ) : null}
                  <td className={styles.num}>{number.format(row.event_day)}</td>
                  <td className={styles.num}>{number.format(row.after_event)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={layout.muted}>Seçkideki ürünler henüz açılmadı.</p>
      )}
    </section>
  );
}
