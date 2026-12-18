import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/database.types";
import { fail, ok, type Result } from "@/shared/result";
import { UUID_PATTERN } from "./paths";
import { READ_ERROR } from "./stage-data";
import { isSelectionStatus, SELECTION_STATUS_LABELS } from "./types";

/** Ekranda gösterilen en fazla kayıt (en yeniler). Sunum ilerledikçe kayıt sayısı hızla artar. */
export const SELECTION_ACTIVITY_LIMIT = 100;

/**
 * `selection_activity_log.action` değerlerinin ekrandaki karşılığı (divizyon-veri
 * `selection_activity_log_action_check`). Listede olmayan kod olduğu gibi gösterilir.
 */
export const SELECTION_ACTIVITY_LABELS: Record<string, string> = {
  created: "Oluşturuldu",
  copied: "Kopyalanarak oluşturuldu",
  published: "Yayınlandı",
  closed: "Kapatıldı",
  archived: "Arşive kaldırıldı",
  unarchived: "Arşivden geri getirildi",
  updated: "Bilgiler düzenlendi",
  product_added: "Ürün eklendi",
  product_removed: "Ürün çıkarıldı",
  products_reordered: "Ürün sırası değişti",
  note_changed: "Ürün notu değişti",
  presentation_started: "Sunum başlatıldı",
  presentation_state_changed: "Sunumda sahne değişti",
  presentation_ended: "Sunum bitirildi",
};

/** `updated` kaydındaki alan kodlarının ekrandaki adı (`update_selection` · `fields`). */
const FIELD_LABELS: Record<string, string> = {
  title: "Başlık",
  description: "Kısa açıklama",
  event_date: "Etkinlik tarihi",
};

export type SelectionActivityEntry = {
  id: number;
  action: string;
  action_label: string;
  /**
   * Neyin değiştiği (Yankı ve Onur kararı, 17 Ara): durum geçişinde "Taslak → Yayında", düzenlemede
   * değişen alanlar, ürün işlemlerinde ürün adı. Log yalnızca bunları tutar; düzenlenen alanın eski ve
   * yeni değeri, not metni ve sıra kaydedilmez. Gösterilecek bir şey yoksa `null`.
   */
  detail: string | null;
  /** Adı ve soyadı; okunamazsa `null`. E-posta okunmaz. */
  actor_name: string | null;
  created_at: string;
};

export type SelectionActivity = {
  entries: SelectionActivityEntry[];
  /** Kayıt sayısı sınıra ulaştı: daha eski kayıtlar ekranda yok. */
  truncated: boolean;
};

type Details = { [key: string]: Json | undefined };

function as_details(value: Json | null): Details {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

const text = (value: Json | undefined): string | null => (typeof value === "string" ? value : null);

const status_label = (value: Json | undefined): string | null => {
  const code = text(value);
  return code && isSelectionStatus(code) ? SELECTION_STATUS_LABELS[code] : code;
};

/** Kaydın ayrıntısını ekrandaki metne çevirir. Ürün adı okunamazsa ürün kısmı boş kalır. */
export function activity_detail(
  action: string,
  raw: Json | null,
  product_names: ReadonlyMap<string, string>,
): string | null {
  const d = as_details(raw);
  const product = (() => {
    const id = text(d.product_id);
    return id ? (product_names.get(id) ?? null) : null;
  })();
  switch (action) {
    case "created":
    case "published":
    case "closed":
    case "archived":
    case "unarchived": {
      const from = status_label(d.from);
      const to = status_label(d.to);
      if (from && to) return `${from} → ${to}`;
      return to;
    }
    case "copied": {
      const to = status_label(d.to);
      const copied = typeof d.copied_count === "number" ? d.copied_count : null;
      const skipped = typeof d.skipped_count === "number" ? d.skipped_count : 0;
      const parts = [
        to,
        copied === null ? null : `${copied} ürün kopyalandı`,
        skipped > 0 ? `${skipped} ürün alınmadı` : null,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(" · ") : null;
    }
    case "updated": {
      const fields = Array.isArray(d.fields)
        ? d.fields.flatMap((f) => (typeof f === "string" ? [FIELD_LABELS[f] ?? f] : []))
        : [];
      return fields.length > 0 ? `Değişen: ${fields.join(", ")}` : null;
    }
    case "product_added":
    case "product_removed":
    case "note_changed":
      return product;
    case "presentation_started":
      return d.rehearsal === true ? "Prova" : null;
    case "presentation_state_changed":
      return product;
    case "presentation_ended":
      return text(d.reason) === "selection_closed" ? "Seçki kapatıldığı için" : null;
    default:
      return null;
  }
}

/**
 * Seçkinin işlem geçmişi (T-068 · AC-4.1.5-05): kim, ne zaman, hangi işlem ve ne değişti; en yeni
 * üstte. Ürün adları `marketplace.products`'tan okunur (çıkarılan ürün dahil).
 * Yalnızca Program Ekibi (`lib/auth` + RLS "selection_activity_log: Program Ekibi okur").
 * Kişi adı `ortak.users`'tan okunur; okunamazsa geçmiş yine gösterilir, ad boş kalır.
 */
export async function get_selection_activity(
  selection_id: string,
): Promise<Result<SelectionActivity>> {
  await requireProgramTeam();
  if (!UUID_PATTERN.test(selection_id)) return ok({ entries: [], truncated: false });
  const db = await createClient();
  const { data, error } = await db
    .schema("marketplace")
    .from("selection_activity_log")
    .select("id, action, actor_id, details, created_at")
    .eq("selection_id", selection_id)
    .order("id", { ascending: false })
    .limit(SELECTION_ACTIVITY_LIMIT);
  if (error) {
    console.error("[selection] işlem geçmişi okunamadı", error.code, error.message);
    return fail(READ_ERROR);
  }
  const rows = data ?? [];

  const actor_ids = Array.from(new Set(rows.map((r) => r.actor_id)));
  const names = new Map<string, string>();
  if (actor_ids.length > 0) {
    const users = await db
      .schema("ortak")
      .from("users")
      .select("id, name, surname")
      .in("id", actor_ids);
    if (users.error) {
      console.error("[selection] işlem geçmişi: kişi adları okunamadı", users.error.code);
    }
    for (const u of users.data ?? []) {
      const full = `${u.name ?? ""} ${u.surname ?? ""}`.trim();
      if (full) names.set(u.id, full);
    }
  }

  const product_ids = Array.from(
    new Set(rows.flatMap((r) => text(as_details(r.details).product_id) ?? [])),
  );
  const product_names = new Map<string, string>();
  if (product_ids.length > 0) {
    const products = await db
      .schema("marketplace")
      .from("products")
      .select("id, name")
      .in("id", product_ids);
    if (products.error) {
      console.error("[selection] işlem geçmişi: ürün adları okunamadı", products.error.code);
    }
    for (const p of products.data ?? []) if (p.name) product_names.set(p.id, p.name);
  }

  return ok({
    entries: rows.map((r) => ({
      id: r.id,
      action: r.action,
      action_label: SELECTION_ACTIVITY_LABELS[r.action] ?? r.action,
      detail: activity_detail(r.action, r.details, product_names),
      actor_name: names.get(r.actor_id) ?? null,
      created_at: r.created_at,
    })),
    truncated: rows.length >= SELECTION_ACTIVITY_LIMIT,
  });
}
