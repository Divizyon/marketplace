import type { PresentationState, Selection } from "./types";

/** Sunuma girecek ürünün sunum kurallarının ihtiyaç duyduğu alanları. */
type DeckSource = { product_id: string; position: number; is_public: boolean };
type DeckItem = { product_id: string };

/**
 * Sunum geçiş mantığı (US-4.2.1, US-4.2.2): saf fonksiyonlar. Sahne ekranı, server action ve
 * izleyici aynı kuralları buradan kullanır.
 *
 * Akış: açılış → ürünler (sunum sırasıyla) → kapanış. Vitrinde olmayan ürün sunuma girmez.
 */

export type Slide = { kind: "opening" } | { kind: "product"; index: number } | { kind: "closing" };

export type StepAction = "next" | "prev" | { jump: number };

/** Sunum kurallarının okuduğu seçki alanları (Selection ve Elif'in SelectionDetailData'sı karşılar). */
export type SelectionInfo = Pick<Selection, "id" | "title" | "status">;

/** Sunuma dahil ürünler: vitrinde olanlar, `position` sırasıyla. */
export function build_deck<T extends DeckSource>(products: readonly T[]): T[] {
  return products.filter((p) => p.is_public).sort((a, b) => a.position - b.position);
}

/** "Sunumu Başlat" yalnızca ürün içeren Taslak (prova) ve Yayında seçkide aktiftir (AC-4.2.1-01). */
export function can_start(selection: SelectionInfo, products: readonly DeckSource[]): boolean {
  const open = selection.status === "draft" || selection.status === "published";
  return open && build_deck(products).length > 0;
}

/** Sunum açılamıyorsa nedeni (AC-4.2.1-01: pasif durum); açılabiliyorsa `null`. */
export function start_blocked_reason(
  selection: SelectionInfo,
  products: readonly DeckSource[],
): string | null {
  if (selection.status === "closed" || selection.status === "archived") {
    return "Kapalı ya da arşivdeki seçkiyle sunum başlatılamaz.";
  }
  return can_start(selection, products)
    ? null
    : "Seçkide sunulacak, vitrinde yayında bir ürün yok.";
}

export function start_presentation(selection: SelectionInfo, now: string): PresentationState {
  return {
    selection_id: selection.id,
    phase: "opening",
    current_product_id: null,
    presented_product_ids: [],
    is_rehearsal: selection.status === "draft",
    updated_at: now,
  };
}

export function end_presentation(state: PresentationState, now: string): PresentationState {
  return { ...state, phase: "ended", current_product_id: null, updated_at: now };
}

/** Durumun sahnedeki karşılığı. Sahnedeki ürün sunumdan çıkmışsa açılış sayılır. */
export function current_slide(state: PresentationState, deck: readonly DeckItem[]): Slide {
  if (state.phase === "closing") return { kind: "closing" };
  if (state.phase !== "live") return { kind: "opening" };
  const index = deck.findIndex((p) => p.product_id === state.current_product_id);
  return index === -1 ? { kind: "opening" } : { kind: "product", index };
}

function slide_state(
  state: PresentationState,
  deck: readonly DeckItem[],
  slide: Slide,
  now: string,
): PresentationState {
  if (slide.kind !== "product") {
    return { ...state, phase: slide.kind, current_product_id: null, updated_at: now };
  }
  const id = deck[slide.index].product_id;
  const presented = state.presented_product_ids.includes(id)
    ? state.presented_product_ids
    : [...state.presented_product_ids, id];
  return {
    ...state,
    phase: "live",
    current_product_id: id,
    presented_product_ids: presented,
    updated_at: now,
  };
}

/**
 * Sonraki, önceki ya da sıra numarasına (1'den) geçiş. Etkisiz adımda (kapanışta ileri, açılışta
 * geri, geçersiz ya da aynı sıra numarası) aynı nesne döner; çağıran yazım yapmaz.
 * `unavailable`: yayından kalkmış ürünler (T-075 AC-04). İleri/geri bunları aynı yönde atlar; böyle
 * bir ürüne doğrudan atlama etkisizdir.
 */
export function step(
  state: PresentationState,
  deck: readonly DeckItem[],
  action: StepAction,
  now: string,
  unavailable: ReadonlySet<string> = new Set(),
): PresentationState {
  const slide = current_slide(state, deck);
  const at = slide_position(slide, deck);

  let target: number;
  if (action === "next") target = Math.min(at + 1, deck.length + 1);
  else if (action === "prev") target = Math.max(at - 1, 0);
  else if (Number.isInteger(action.jump) && action.jump >= 1 && action.jump <= deck.length) {
    target = action.jump;
  } else return state;

  const blocked = (t: number) =>
    t >= 1 && t <= deck.length && unavailable.has(deck[t - 1].product_id);
  if (typeof action === "object" && blocked(target)) return state;
  const direction = action === "prev" ? -1 : 1;
  while (blocked(target)) target += direction;

  if (target === at) return state;
  const next: Slide =
    target === 0
      ? { kind: "opening" }
      : target === deck.length + 1
        ? { kind: "closing" }
        : { kind: "product", index: target - 1 };
  return slide_state(state, deck, next, now);
}

/** Slaytın tek sıradaki yeri: 0 açılış, 1..n ürünler, n + 1 kapanış. */
function slide_position(slide: Slide, deck: readonly DeckItem[]): number {
  return slide.kind === "opening"
    ? 0
    : slide.kind === "closing"
      ? deck.length + 1
      : slide.index + 1;
}

/** Bir geçişte üzerinden atlanan (yayından kalkmış) ürünler, geçiş sırasıyla. */
export function skipped_products(
  from: PresentationState,
  to: PresentationState,
  deck: readonly DeckItem[],
  unavailable: ReadonlySet<string>,
): string[] {
  const a = slide_position(current_slide(from, deck), deck);
  const b = slide_position(current_slide(to, deck), deck);
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const between = deck.slice(lo, hi - 1).map((p) => p.product_id);
  return (a < b ? between : between.reverse()).filter((id) => unavailable.has(id));
}

/** Sahnedeki "3 / 10" bilgisi; açılış ve kapanışta yok (AC-4.2.2-05). */
export function progress(
  slide: Slide,
  deck: readonly DeckItem[],
): { current: number; total: number } | null {
  return slide.kind === "product" ? { current: slide.index + 1, total: deck.length } : null;
}

/**
 * Kapanış ekranı: metin seçkiden oluşur; Taslak seçkide bağlantı ve QR gösterilmez, bu yüzden metin
 * bağlantıya değil provanın bittiğine değinir (AC-4.2.1-03).
 */
export function closing_info(selection: SelectionInfo): { text: string; show_link: boolean } {
  const show_link = selection.status === "published";
  const ending = show_link
    ? "Ürünlere telefonundan seçki bağlantısıyla ulaşabilirsin."
    : "Prova sunumu sona erdi.";
  return { text: `${selection.title} sunumunu izlediğin için teşekkürler. ${ending}`, show_link };
}

/** Sunucu görünümündeki prova uyarısı (AC-4.2.1-04). Sahnede gösterilmez; gösterim T-074'te. */
export function rehearsal_warning(state: PresentationState): string | null {
  return state.is_rehearsal ? "Seçki yayında değil; seçki bağlantısı izleyicilere kapalı" : null;
}
