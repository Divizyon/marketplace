import layout from "@/shared/ui/layout.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SELECTION_STATS_CSV_PATH } from "../paths";
import { get_access_stats } from "../stats";
import styles from "./SelectionStats.module.css";
import { SelectionStatsTable } from "./SelectionStatsTable";

/**
 * Seçki detayındaki erişim istatistikleri (US-4.3.3). Sunucu bileşeni; seçki detayında
 * `<Suspense><SelectionStats selection_id={…} /></Suspense>` olarak kullanılır.
 * "Etkinlik öncesi" sütunu ekranda yalnızca sıfırdan büyükse görünür; CSV'de her zaman vardır.
 * Sıralama istemcide, tabloda yapılır (SelectionStatsTable); CSV sunucunun sırasıyla kalır.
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
        <SelectionStatsTable rows={rows} show_before={before} />
      ) : (
        <p className={layout.muted}>Seçkideki ürünler henüz açılmadı.</p>
      )}
    </section>
  );
}
