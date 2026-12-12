"use server";

import { requireProgramTeam } from "@/lib/auth/permissions";
import { build_deck, can_start, end_presentation, start_presentation } from "./presentation";
import { synthetic } from "./synthetic";
import type { PresentationPhase, PresentationState } from "./types";

export type PresentationUpdate = {
  phase: Exclude<PresentationPhase, "not_started">;
  current_product_id: string | null;
};

const PHASES: readonly PresentationUpdate["phase"][] = ["opening", "live", "closing", "ended"];

/**
 * Sahnenin her geçişte yazdığı sunum durumu (AC-4.2.2-04). İzleyiciler bunu yoklamayla okur.
 * Yalnızca Program Ekibi. İstemciden yalnızca aşama ve sahnedeki ürün gelir; sunulanlar listesi,
 * prova işareti ve zaman sunucuda hesaplanır. Sahnedeki ürün sunuma dahil değilse yazılmaz.
 *
 * Eşzamanlılık: sahne tek yazardır ve yalnızca son durumu sırayla gönderir; `updated_at` koşulu
 * yok. Sunucu görünümü (T-074) de yazınca koşullu güncelleme gerekir.
 */
export async function save_presentation_state(
  selection_id: unknown,
  update: unknown,
): Promise<{ ok: boolean }> {
  await requireProgramTeam();
  if (typeof selection_id !== "string" || !is_update(update)) return { ok: false };

  const selection = synthetic.selection_by_id(selection_id);
  if (!selection) return { ok: false };
  const products = synthetic.products(selection.id);
  if (!can_start(selection, products)) return { ok: false };

  const deck = build_deck(products);
  const on_stage = update.current_product_id;
  if ((update.phase === "live") !== (on_stage !== null)) return { ok: false };
  if (on_stage !== null && !deck.some((p) => p.product_id === on_stage)) return { ok: false };

  const now = new Date().toISOString();
  const previous = synthetic.presentation(selection.id);
  const restart = previous.phase === "not_started" || previous.phase === "ended";

  let next: PresentationState;
  if (update.phase === "ended") next = end_presentation(previous, now);
  else {
    const base = restart ? start_presentation(selection, now) : previous;
    next = {
      ...base,
      phase: update.phase,
      current_product_id: on_stage,
      presented_product_ids:
        on_stage === null || base.presented_product_ids.includes(on_stage)
          ? base.presented_product_ids
          : [...base.presented_product_ids, on_stage],
      is_rehearsal: selection.status === "draft",
      updated_at: now,
    };
  }
  synthetic.save_presentation(next);
  return { ok: true };
}

function is_update(value: unknown): value is PresentationUpdate {
  if (typeof value !== "object" || value === null) return false;
  const { phase, current_product_id } = value as Record<string, unknown>;
  return (
    PHASES.includes(phase as PresentationUpdate["phase"]) &&
    (current_product_id === null || typeof current_product_id === "string")
  );
}
