/**
 * Başlamış sprint listesi (PO kararı, Emine 10 Ara): `ortak.sprints`'ten başlangıcı bugün ya da daha
 * önce olan sprintler, en yeni başlangıç en üstte (aktif sprint en üstte, sonra yeniden eskiye).
 * Başlamamış sprintler listede yer almaz.
 *
 * Ürün formu (T-001) ve inceleme kuyruğu (T-018) aynı listeyi kullanır (Tech Lead, 10 Ara).
 */

/** Liste okunamadığında gösterilen metin. */
export const SPRINT_LIST_ERROR = "Sprint listesi şu an okunamadı.";

/** `ortak.sprints` satırı ve bağlı iterasyonun adı. */
export type SprintRow = {
  id: number;
  name: string;
  iteration_name: string | null;
  starts_on: string;
  ends_on: string;
};

/** Ekranda gösterilen sprint seçeneği. */
export type SprintOption = SprintRow & {
  /** Sprint adı; aynı adlı birden fazla sprint varsa "Ad · İterasyon N". */
  label: string;
};

const ISTANBUL_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Europe/Istanbul'a göre bugünün tarihi, `YYYY-MM-DD` (Postgres `date` ile karşılaştırılır). */
export function istanbulToday(now: Date = new Date()): string {
  return ISTANBUL_DATE.format(now);
}

/**
 * Etiket kuralı (Arda, 10 Ara): yalnız sprint adı. Ad listede birden fazla geçiyorsa iterasyon adı
 * eklenir ("Sprint 1 · İterasyon 1"); iterasyon adı yoksa yalnız ad kalır.
 */
export function withSprintLabels(rows: readonly SprintRow[]): SprintOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.name, (counts.get(row.name) ?? 0) + 1);

  return rows.map((row) => {
    const duplicate = (counts.get(row.name) ?? 0) > 1;
    const label =
      duplicate && row.iteration_name ? `${row.name} · ${row.iteration_name}` : row.name;
    return { ...row, label };
  });
}
