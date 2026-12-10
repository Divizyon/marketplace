/**
 * Tarih ve saat: zamanlar UTC saklanır, Europe/Istanbul gösterilir (AGENTS.md · İsimlendirme).
 * `shared/format.ts` yalnızca tarih biçimler; T-026 kararıyla saatli biçim bu feature'da yereldir.
 */
const dateTimeFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

export function formatDateTime(isoUtc: string): string {
  return dateTimeFormatter.format(new Date(isoUtc));
}
