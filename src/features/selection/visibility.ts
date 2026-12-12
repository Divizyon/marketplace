import type { PresentationState } from "./types";

export type ViewerPhase = "not_started" | "live" | "ended";

export type Visibility = {
  phase: ViewerPhase;
  /** "Şu an sahnede" ürünü; yoksa "Şu anda sahnede sunum yok". */
  current_id: string | null;
  /** Listelenecek ürünler, sunum sırasıyla. */
  listed_ids: string[];
  /** "X ürün daha sunulacak". */
  remaining: number;
};

/**
 * İzleyicinin gördüğü liste (US-4.3.2): sunumdan önce boş, sunum sürerken sunulanlar ve sahnedeki
 * ürün, bitince hepsi. Prova (Taslak seçki) izleyiciye yansımaz. `deck` vitrindeki ürünlerdir,
 * sunum sırasıyla (presentation.ts · build_deck).
 */
export function visible_products(
  deck: readonly { product_id: string }[],
  state: PresentationState,
): Visibility {
  if (state.is_rehearsal || state.phase === "not_started") {
    return { phase: "not_started", current_id: null, listed_ids: [], remaining: deck.length };
  }
  if (state.phase === "ended") {
    return {
      phase: "ended",
      current_id: null,
      listed_ids: deck.map((p) => p.product_id),
      remaining: 0,
    };
  }
  const in_deck = (id: string | null) => deck.some((p) => p.product_id === id);
  const current_id =
    state.phase === "live" && in_deck(state.current_product_id) ? state.current_product_id : null;
  const shown = new Set([...state.presented_product_ids, ...(current_id ? [current_id] : [])]);
  const listed_ids = deck.map((p) => p.product_id).filter((id) => shown.has(id));
  return { phase: "live", current_id, listed_ids, remaining: deck.length - listed_ids.length };
}
