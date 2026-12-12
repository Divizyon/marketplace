import "server-only";
import type {
  AccessChannel,
  PresentationState,
  Selection,
  SelectionProduct,
  ShortCodeTarget,
} from "./types";

/**
 * SENTETİK VERİ KATMANI. Seçki tabloları (divizyon-veri #220) dev'e uygulanmadı; sunum durumu,
 * ürün kısa kodları ve erişim sayacı için şema yok. Gerçek tablolar gelince yalnızca bu dosya ve
 * queries.ts / short-link.ts değişir.
 *
 * shortcut: durum sunucu belleğinde tutulur. Sentetik: preview'da sunucu örnekleri belleği
 * paylaşmaz, izleyici eski ürünü görebilir; divizyon-veri'deki sunum durumu tablosuna bağlanınca
 * çözülür. `globalThis`, aynı süreçteki route handler, sayfa ve server action'ın tek kopyayı
 * görmesi içindir.
 */

const EPOCH = "2026-12-12T09:00:00.000Z";

const id = (n: number) => `5e1ec710-0000-4000-8000-${String(n).padStart(12, "0")}`;
const product_id = (n: number) => `9a0d0c70-0000-4000-8000-${String(n).padStart(12, "0")}`;

function selection(
  n: number,
  status: Selection["status"],
  short_code: string,
  title: string,
): Selection {
  return {
    id: id(n),
    title,
    description:
      n === 1 ? "021 x Divizyon ürün ekiplerinin sahne sunumları ve canlı demolar." : null,
    event_date: "2026-12-14",
    status,
    short_code,
    updated_at: EPOCH,
  };
}

function product(
  n: number,
  position: number,
  short_code: string,
  is_public = true,
): SelectionProduct {
  return {
    product_id: product_id(n),
    position,
    note: null,
    short_code,
    name: `Örnek ürün ${n}`,
    slug: `ornek-urun-${n}`,
    summary: `Örnek ürün ${n} için kısa özet: ekibin çözdüğü sorun ve ürünün sunduğu çözüm.`,
    team_name: `Squad 0${(n % 4) + 1}`,
    cover_path: null,
    is_public,
  };
}

const SELECTIONS: Selection[] = [
  selection(1, "published", "AB2CD3EF", "Demo Day · Aralık"),
  selection(2, "draft", "GH4JK5MN", "Prova seçkisi"),
  selection(3, "closed", "PQ6RS7TU", "Kapalı seçki"),
  selection(4, "archived", "VW8XY9ZA", "Arşivdeki seçki"),
  selection(5, "published", "BC2DE3FG", "Ürünsüz seçki"),
];

const PRODUCTS: Record<string, SelectionProduct[]> = {
  [id(1)]: [
    product(1, 1, "HK2M3N4P"),
    product(2, 2, "HK2M3N5Q"),
    product(3, 3, "HK2M3N6R"),
    // Vitrinden kalkmış ürün: sunumda ve izleyicide atlanır.
    product(4, 4, "HK2M3N7S", false),
    product(5, 5, "HK2M3N8T"),
    product(6, 6, "HK2M3N9U"),
  ],
  [id(2)]: [product(7, 1, "JR2T3V4W"), product(8, 2, "JR2T3V5X")],
  [id(3)]: [product(1, 1, "JR2T3V6Y")],
  [id(4)]: [product(2, 1, "JR2T3V7Z")],
  [id(5)]: [],
};

function initial_state(selection_id: string): PresentationState {
  return {
    selection_id,
    phase: "not_started",
    current_product_id: null,
    presented_product_ids: [],
    is_rehearsal: false,
    updated_at: EPOCH,
  };
}

type Store = {
  presentations: Map<string, PresentationState>;
  /** Anahtar: kısa kod|channel|day. Kod seçkiyi ya da seçki × ürünü belirler; kimlik tutulmaz. */
  access_counts: Map<string, number>;
};

const store_key = Symbol.for("marketplace.selection.synthetic");
const global_store = globalThis as typeof globalThis & { [store_key]?: Store };
const store: Store = (global_store[store_key] ??= {
  presentations: new Map(),
  access_counts: new Map(),
});

export const synthetic = {
  selection_by_id: (selection_id: string) => SELECTIONS.find((s) => s.id === selection_id) ?? null,
  products: (selection_id: string) => PRODUCTS[selection_id] ?? [],

  resolve_code(code: string): ShortCodeTarget | null {
    for (const selection of SELECTIONS) {
      const available = selection.status === "published";
      if (selection.short_code === code) {
        return { kind: "selection", available, selection_id: selection.id, product_slug: null };
      }
      const product = PRODUCTS[selection.id]?.find((p) => p.short_code === code);
      if (product) {
        return {
          kind: "product",
          available,
          selection_id: selection.id,
          product_slug: product.slug,
        };
      }
    }
    return null;
  },

  presentation: (selection_id: string) =>
    store.presentations.get(selection_id) ?? initial_state(selection_id),

  save_presentation(state: PresentationState) {
    store.presentations.set(state.selection_id, state);
  },

  record_access(code: string, channel: AccessChannel, day: string) {
    const key = [code, channel, day].join("|");
    store.access_counts.set(key, (store.access_counts.get(key) ?? 0) + 1);
  },

  access_counts: () => new Map(store.access_counts),

  /** Yalnızca testler için. */
  all_codes: () => [
    ...SELECTIONS.map((s) => s.short_code),
    ...Object.values(PRODUCTS).flatMap((list) => list.map((p) => p.short_code)),
  ],
};
