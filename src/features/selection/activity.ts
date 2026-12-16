import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { UUID_PATTERN } from "./paths";
import { READ_ERROR } from "./stage-data";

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

export type SelectionActivityEntry = {
  id: number;
  action: string;
  action_label: string;
  /** Adı ve soyadı; okunamazsa `null`. E-posta okunmaz. */
  actor_name: string | null;
  created_at: string;
};

export type SelectionActivity = {
  entries: SelectionActivityEntry[];
  /** Kayıt sayısı sınıra ulaştı: daha eski kayıtlar ekranda yok. */
  truncated: boolean;
};

/**
 * Seçkinin işlem geçmişi (T-068 · AC-4.1.5-05): kim, ne zaman, hangi işlem; en yeni üstte.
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
    .select("id, action, actor_id, created_at")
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

  return ok({
    entries: rows.map((r) => ({
      id: r.id,
      action: r.action,
      action_label: SELECTION_ACTIVITY_LABELS[r.action] ?? r.action,
      actor_name: names.get(r.actor_id) ?? null,
      created_at: r.created_at,
    })),
    truncated: rows.length >= SELECTION_ACTIVITY_LIMIT,
  });
}
