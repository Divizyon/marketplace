/** Zamanlar UTC saklanır, Europe/Istanbul gösterilir (ADR v8 §2). */
const dateFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeZone: "Europe/Istanbul",
});

export function formatDate(isoUtc: string): string {
  return dateFormatter.format(new Date(isoUtc));
}
