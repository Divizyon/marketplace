import { formatActorName } from "./actor";
import { getActionLabel, getFieldLabel, getMaturityLabel, getStatusLabel } from "./labels";
import type {
  ActivityLogLookup,
  ProductFieldChange,
  ProductHistoryEntry,
  ProductHistorySummary,
} from "./types";

export type RawActivityLogRow = {
  id: number;
  action: string;
  actor_id: string | null;
  actor_name?: string | null;
  actor_is_masked?: boolean;
  details: unknown;
  created_at: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function lookupMapValue(map: ReadonlyMap<string, string> | undefined, key: string): string | null {
  if (!map) return null;
  return map.get(key) ?? null;
}

function resolveUser(id: unknown, lookup: ActivityLogLookup): string {
  const key = asNonEmptyString(id);
  if (!key) return "—";
  const name = asNonEmptyString(lookupMapValue(lookup.users, key));
  if (name) return formatActorName(name, false);
  return UUID_PATTERN.test(key) ? formatActorName(null, false) : key;
}

function resolveRole(code: unknown, lookup: ActivityLogLookup): string {
  const key = asNonEmptyString(code);
  if (!key) return "—";
  return lookupMapValue(lookup.project_roles, key) ?? key;
}

function resolveGuestName(
  details: Record<string, unknown>,
  lookup: ActivityLogLookup,
  inferredGuests: ReadonlyMap<string, string>,
): string {
  const direct = asNonEmptyString(details.full_name);
  if (direct) return direct;
  const guestId = asNonEmptyString(details.guest_id);
  if (guestId) {
    const fromLookup = asNonEmptyString(lookupMapValue(lookup.guests, guestId));
    if (fromLookup) return fromLookup;
    const inferred = asNonEmptyString(inferredGuests.get(guestId));
    if (inferred) return inferred;
  }
  return "Hesapsız üye";
}

function formatFieldValue(field: string, val: unknown, lookup: ActivityLogLookup): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "boolean") return val ? "Evet" : "Hayır";
  if (Array.isArray(val)) {
    if (val.length === 0) return "—";
    return val.map((item) => formatFieldValue(field, item, lookup)).join(", ");
  }
  if (typeof val === "object") return "—";

  const raw = String(val);

  if (field === "maturity") {
    return lookupMapValue(lookup.maturity_levels, raw) ?? getMaturityLabel(raw);
  }
  if (field === "status") return getStatusLabel(raw);
  if (field === "project_role") return resolveRole(raw, lookup);
  if (field === "category") return lookupMapValue(lookup.categories, raw) ?? raw;
  if (field === "platform" || field === "platforms") {
    return lookupMapValue(lookup.platforms, raw) ?? raw;
  }
  if (field === "source") return lookupMapValue(lookup.sources, raw) ?? raw;
  if (field === "technologies") return lookupMapValue(lookup.technologies, raw) ?? raw;
  if (field === "team_id" || field === "team") {
    const found = lookupMapValue(lookup.teams, raw);
    if (found) return found;
    return UUID_PATTERN.test(raw) ? "Ekip" : raw;
  }
  if (field === "sprint_id" || field === "sprint") {
    return lookupMapValue(lookup.sprints, raw) ?? raw;
  }
  if (field === "period_id" || field === "period") {
    const found = lookupMapValue(lookup.periods, raw);
    if (found) return found;
    return UUID_PATTERN.test(raw) ? "Dönem" : raw;
  }
  if (field === "partner_id") {
    const found = lookupMapValue(lookup.partners, raw);
    if (found) return found;
    return UUID_PATTERN.test(raw) ? "Partner" : raw;
  }
  if (field === "show_name_in_showcase") {
    return raw === "true" ? "Açık" : raw === "false" ? "Gizli" : raw;
  }

  return raw;
}

function inferGuestNamesFromRows(rows: RawActivityLogRow[]): Map<string, string> {
  const map = new Map<string, string>();
  const ascending = [...rows].sort((a, b) => a.id - b.id);

  for (const row of ascending) {
    if (!isRecord(row.details)) continue;
    const guestId = asNonEmptyString(row.details.guest_id);
    if (!guestId) continue;

    const directName = asNonEmptyString(row.details.full_name);
    if (directName) {
      map.set(guestId, directName);
      continue;
    }

    if (isRecord(row.details.to)) {
      const toName = asNonEmptyString(row.details.to.full_name);
      if (toName) {
        map.set(guestId, toName);
        continue;
      }
    }

    if (isRecord(row.details.from)) {
      const fromName = asNonEmptyString(row.details.from.full_name);
      if (fromName && !map.has(guestId)) {
        map.set(guestId, fromName);
      }
    }
  }

  return map;
}

function parseFieldList(value: unknown): string | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const labels = value
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((field) => getFieldLabel(field));
  return labels.length > 0 ? labels.join(", ") : null;
}

function parseReason(action: string, details: unknown): string | null {
  if (!isRecord(details)) return null;
  if (
    action !== "archived" &&
    action !== "unpublished" &&
    action !== "rejected" &&
    action !== "revision_rejected"
  ) {
    return null;
  }
  return asNonEmptyString(details.reason);
}

function parseEntryDetails(
  action: string,
  details: unknown,
  lookup: ActivityLogLookup,
  inferredGuests: ReadonlyMap<string, string>,
): { changes: ProductFieldChange[]; notes: string[] } {
  if (!isRecord(details)) return { changes: [], notes: [] };

  const changes: ProductFieldChange[] = [];
  const notes: string[] = [];

  // 1) Çoklu alan değişikliği listesi (product_updated)
  if (Array.isArray(details.changes)) {
    for (const item of details.changes) {
      if (!isRecord(item)) continue;
      const field = asNonEmptyString(item.field);
      if (!field) continue;
      changes.push({
        field,
        field_label: getFieldLabel(field),
        from: formatFieldValue(field, item.from, lookup),
        to: formatFieldValue(field, item.to, lookup),
      });
    }
    return { changes, notes };
  }

  // 2) Hesapsız üye güncelleme (QA T-090: ham JSON yerine alan bazında eski → yeni)
  if (action === "guest_member_updated" && isRecord(details.from) && isRecord(details.to)) {
    const oldName = asNonEmptyString(details.from.full_name);
    const newName = asNonEmptyString(details.to.full_name);
    const oldRole = asNonEmptyString(details.from.project_role);
    const newRole = asNonEmptyString(details.to.project_role);

    if (oldName !== newName) {
      changes.push({
        field: "full_name",
        field_label: getFieldLabel("full_name"),
        from: oldName ?? "—",
        to: newName ?? "—",
      });
    } else if (newName) {
      notes.push(`Üye: ${newName}`);
    }

    if (oldRole !== newRole) {
      changes.push({
        field: "project_role",
        field_label: getFieldLabel("project_role"),
        from: resolveRole(oldRole, lookup),
        to: resolveRole(newRole, lookup),
      });
    }
    return { changes, notes };
  }

  // 3) Hesapsız üye görünürlük değişikliği (QA T-090: hangi üyenin adı açıldığı/kapandığı)
  if (action === "guest_member_visibility_changed") {
    const guestName = resolveGuestName(details, lookup, inferredGuests);
    notes.push(`Üye: ${guestName}`);
    if ("from" in details && "to" in details) {
      changes.push({
        field: "show_name_in_showcase",
        field_label: getFieldLabel("show_name_in_showcase"),
        from: details.from ? "Açık" : "Gizli",
        to: details.to ? "Açık" : "Gizli",
      });
    }
    if (details.reason === "name_changed") {
      notes.push("Ad değiştiği için vitrinde ad görünürlüğü izni sıfırlandı.");
    }
    return { changes, notes };
  }

  // 4) Hesapsız üye ekleme / çıkarma
  if (action === "guest_member_added" || action === "guest_member_removed") {
    const guestName = resolveGuestName(details, lookup, inferredGuests);
    const role = asNonEmptyString(details.project_role);
    notes.push(role ? `Üye: ${guestName} · ${resolveRole(role, lookup)}` : `Üye: ${guestName}`);
    return { changes, notes };
  }

  // 5) Ürün ekibi üye işlemleri
  if (action === "member_added" || action === "member_removed" || action === "member_left") {
    const member = resolveUser(details.user_id, lookup);
    const role = asNonEmptyString(details.project_role);
    notes.push(role ? `Üye: ${member} · ${resolveRole(role, lookup)}` : `Üye: ${member}`);
    return { changes, notes };
  }

  if (action === "member_role_changed") {
    notes.push(`Üye: ${resolveUser(details.user_id, lookup)}`);
    changes.push({
      field: "project_role",
      field_label: getFieldLabel("project_role"),
      from: resolveRole(details.previous_project_role, lookup),
      to: resolveRole(details.project_role, lookup),
    });
    return { changes, notes };
  }

  // 6) Sahiplik devri ve geri alma
  if (action === "ownership_transferred" || action === "ownership_transfer_reverted") {
    if ("previous_owner_id" in details || "new_owner_id" in details) {
      changes.push({
        field: "ownership",
        field_label: "Ürün Sahibi",
        from: resolveUser(details.previous_owner_id, lookup),
        to: resolveUser(details.new_owner_id, lookup),
      });
    }
    return { changes, notes };
  }

  // 7) Gönderim, yayın, ret ve revizyon detayları
  if (action === "submitted") {
    const prev = asNonEmptyString(details.previous_status);
    if (prev) {
      changes.push({
        field: "status",
        field_label: "Durum",
        from: getStatusLabel(prev),
        to: getStatusLabel("pending_review"),
      });
    }
    return { changes, notes };
  }

  if (action === "published") {
    if (details.partner_approved === true) {
      notes.push("Partner onayı ile yayımlandı.");
    }
    return { changes, notes };
  }

  if (action === "rejected" || action === "revision_rejected") {
    const rejectedFields = parseFieldList(details.rejected_fields);
    if (rejectedFields) notes.push(`İşaretli alanlar: ${rejectedFields}`);
    return { changes, notes };
  }

  if (action === "revision_submitted" || action === "revision_approved") {
    const changedFields = parseFieldList(details.changed_fields);
    if (changedFields) notes.push(`Değişen alanlar: ${changedFields}`);
    return { changes, notes };
  }

  // 8) Tekil alan değişikliği kayıtları (team_changed, maturity_changed, period_changed, sprint_changed vb.)
  if ("from" in details && "to" in details) {
    const field = action.replace(/_changed$/, "");
    changes.push({
      field,
      field_label: getFieldLabel(field),
      from: formatFieldValue(field, details.from, lookup),
      to: formatFieldValue(field, details.to, lookup),
    });
  }

  return { changes, notes };
}

/**
 * `activity_log` / `get_product_activity_log` satırlarını en yeni üstte sıralı işlem geçmişi
 * özetine dönüştürür. Salt okunurdur; ham anahtar, ham JSON ya da ham UUID üretmez.
 */
export function buildProductHistorySummary(
  rows: RawActivityLogRow[],
  actor_names: ReadonlyMap<string, string> = new Map(),
  lookup: ActivityLogLookup = {},
): ProductHistorySummary {
  const mergedUsers =
    actor_names.size > 0
      ? new Map([...(lookup.users ?? []), ...actor_names])
      : (lookup.users ?? new Map<string, string>());
  const resolvedLookup: ActivityLogLookup = { ...lookup, users: mergedUsers };
  const inferredGuests = inferGuestNamesFromRows(rows);
  const sorted = [...rows].sort((a, b) => b.id - a.id);

  const entries: ProductHistoryEntry[] = sorted.map((row) => {
    const { changes, notes } = parseEntryDetails(
      row.action,
      row.details,
      resolvedLookup,
      inferredGuests,
    );
    return {
      id: row.id,
      action: row.action,
      action_label: getActionLabel(row.action),
      actor_id: row.actor_id,
      actor_name:
        row.actor_name !== undefined
          ? row.actor_name
          : row.actor_id
            ? (actor_names.get(row.actor_id) ?? null)
            : null,
      actor_is_masked: row.actor_is_masked,
      created_at: row.created_at,
      changes,
      reason: parseReason(row.action, row.details),
      ...(notes.length > 0 ? { notes } : {}),
    };
  });

  const created_entry = [...entries].reverse().find((e) => e.action === "created") ?? null;
  const last_entry = entries[0] ?? null;

  return {
    created_by: created_entry
      ? {
          actor_id: created_entry.actor_id,
          actor_name: created_entry.actor_name,
          actor_is_masked: created_entry.actor_is_masked,
          at: created_entry.created_at,
        }
      : null,
    last_edited_by: last_entry
      ? {
          actor_id: last_entry.actor_id,
          actor_name: last_entry.actor_name,
          actor_is_masked: last_entry.actor_is_masked,
          at: last_entry.created_at,
        }
      : null,
    entries,
  };
}
