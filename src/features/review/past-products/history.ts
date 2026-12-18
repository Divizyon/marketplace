import type { ProductFieldChange, ProductHistoryEntry, ProductHistorySummary } from "./types";

const FIELD_LABELS: Record<string, string> = {
  name: "Ad",
  summary: "Özet",
  description: "Açıklama",
  category: "Kategori",
  platform: "Platform",
  source: "Kaynak",
  slug: "Sayfa adresi",
  partner_id: "Partner",
  support_email: "Destek e-postası",
  maturity: "Olgunluk seviyesi",
  video_url: "Tanıtım videosu",
  sprint_id: "Sprint",
  period_id: "Dönem",
  team_id: "Ekip",
  technologies: "Teknolojiler",
};

const ACTION_LABELS: Record<string, string> = {
  created: "Oluşturuldu",
  submitted: "İncelemeye gönderildi",
  withdrawn: "İncelemeden çekildi",
  published: "Yayımlandı",
  rejected: "Geri çevrildi",
  unpublished: "Yayından kaldırıldı",
  archived: "Arşivlendi",
  unarchived: "Arşivden çıkarıldı",
  deleted: "Silindi",
  product_updated: "Ürün alanları güncellendi",
  maturity_changed: "Olgunluk seviyesi değişti",
  team_changed: "Ekip değişti",
  sprint_changed: "Sprint değişti",
  period_changed: "Dönem değişti",
  past_period_changed: "Geçmiş dönem işareti değişti",
  member_added: "Üye eklendi",
  member_removed: "Üye çıkarıldı",
  member_left: "Üye ayrıldı",
  member_role_changed: "Üye rolü değişti",
  ownership_transferred: "Yönetim devredildi",
  ownership_transfer_reverted: "Yönetim devri geri alındı",
  guest_member_added: "Hesapsız üye eklendi",
  guest_member_updated: "Hesapsız üye güncellendi",
  guest_member_removed: "Hesapsız üye çıkarıldı",
  guest_member_visibility_changed: "Hesapsız üye görünürlüğü değişti",
};

export type RawActivityLogRow = {
  id: number;
  action: string;
  actor_id: string;
  details: unknown;
  created_at: string;
};

function formatValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "boolean") return val ? "Evet" : "Hayır";
  if (Array.isArray(val)) return val.length > 0 ? val.map(String).join(", ") : "—";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

function parseFieldChanges(action: string, details: unknown): ProductFieldChange[] {
  if (!details || typeof details !== "object") return [];
  const obj = details as Record<string, unknown>;

  if (Array.isArray(obj.changes)) {
    const result: ProductFieldChange[] = [];
    for (const item of obj.changes) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Record<string, unknown>;
      const field = typeof entry.field === "string" ? entry.field : "";
      if (!field) continue;
      result.push({
        field,
        field_label: FIELD_LABELS[field] ?? field,
        from: formatValue(entry.from),
        to: formatValue(entry.to),
      });
    }
    return result;
  }

  // Tekil alan değişikliği kayıtları (team_changed, maturity_changed, period_changed, sprint_changed vb.)
  if ("from" in obj && "to" in obj) {
    const field = action.replace(/_changed$/, "");
    return [
      {
        field,
        field_label: FIELD_LABELS[field] ?? ACTION_LABELS[action] ?? field,
        from: formatValue(obj.from),
        to: formatValue(obj.to),
      },
    ];
  }

  return [];
}

function parseArchiveReason(action: string, details: unknown): string | null {
  if (action !== "archived" || !details || typeof details !== "object") return null;
  const raw = (details as Record<string, unknown>).reason;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * `activity_log` satırlarını en yeni üstte sıralı işlem geçmişi özetine dönüştürür
 * (T-088 · AC-6.2.1-03/04). Salt okunurdur; ekleyen ve son düzenleyen bilgisini çıkarır.
 */
export function buildProductHistorySummary(
  rows: RawActivityLogRow[],
  actor_names: ReadonlyMap<string, string>,
): ProductHistorySummary {
  const sorted = [...rows].sort((a, b) => b.id - a.id);

  const entries: ProductHistoryEntry[] = sorted.map((row) => ({
    id: row.id,
    action: row.action,
    action_label: ACTION_LABELS[row.action] ?? row.action,
    actor_id: row.actor_id,
    actor_name: actor_names.get(row.actor_id) ?? null,
    created_at: row.created_at,
    changes: parseFieldChanges(row.action, row.details),
    reason: parseArchiveReason(row.action, row.details),
  }));

  const created_entry = [...entries].reverse().find((e) => e.action === "created") ?? null;
  const last_entry = entries[0] ?? null;

  return {
    created_by: created_entry
      ? {
          actor_id: created_entry.actor_id,
          actor_name: created_entry.actor_name,
          at: created_entry.created_at,
        }
      : null,
    last_edited_by: last_entry
      ? {
          actor_id: last_entry.actor_id,
          actor_name: last_entry.actor_name,
          at: last_entry.created_at,
        }
      : null,
    entries,
  };
}
