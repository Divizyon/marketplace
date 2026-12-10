import { beforeEach, describe, expect, it, vi } from "vitest";
import { getProductStatusBar } from "./queries";
import { getOpenRevision } from "./revision-queries";

vi.mock("server-only", () => ({}));
vi.mock("./revision-queries", () => ({
  getOpenRevision: vi.fn(),
  getLatestRejectedRevision: vi.fn(),
}));

// Sentetik veri. activity_log taklidi gerçek sorgunun filtre ve sıralamasını uygular:
// `eq("action")` süzer, en yeni kayıt `created_at DESC, id DESC` ile seçilir.
type LogRow = {
  id: number;
  action: string;
  created_at: string;
  actor_id?: string;
  revision_id?: string;
};
let log_rows: LogRow[] = [];
let log_error: { message: string } | null = null;
let product_row: Record<string, unknown> | null = null;

function table(name: string) {
  let action: string | null = null;
  let actions: string[] | null = null;
  let revision_id: string | null = null;
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      if (name === "activity_log" && column === "action") action = value;
      if (name === "activity_log" && column === "revision_id") revision_id = value;
      return builder;
    },
    in: (column: string, values: string[]) => {
      if (name === "activity_log" && column === "action") actions = values;
      return builder;
    },
    order: () => builder,
    limit: () => builder,
    maybeSingle: async () => {
      if (name === "products") return { data: product_row, error: null };
      if (name === "product_revisions") return { data: null, error: null };
      if (log_error) return { data: null, error: log_error };
      const newest = log_rows
        .filter(
          (r) =>
            (!action || r.action === action) &&
            (!actions || actions.includes(r.action)) &&
            (!revision_id || r.revision_id === revision_id),
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)[0];
      return {
        data: newest ? { created_at: newest.created_at, actor_id: newest.actor_id ?? "" } : null,
        error: null,
      };
    },
  };
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ schema: () => ({ from: table }) }),
}));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const T1 = "2026-12-01T09:00:00+00:00";
const T2 = "2026-12-02T09:00:00+00:00";
const T3 = "2026-12-03T09:00:00+00:00";

const product = (status: string, extra: Record<string, unknown> = {}) => ({
  id: PRODUCT_ID,
  status,
  rejection_reason: null,
  rejected_fields: null,
  unpublish_reason: null,
  ...extra,
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  log_rows = [];
  log_error = null;
  product_row = product("draft");
});

describe("getProductStatusBar · son işlem tarihi", () => {
  it("yeni taslakta yalnızca oluşturma kaydı varsa tarih kaybolmaz", async () => {
    log_rows = [{ id: 1, action: "created", created_at: T1 }];
    const result = await getProductStatusBar(PRODUCT_ID);
    expect(result).toMatchObject({ ok: true, data: { status: "draft", last_action_at: T1 } });
  });

  it("daha yeni ekip ya da olgunluk kaydı varsa eski durum geçişi tarihi gösterilmez", async () => {
    log_rows = [
      { id: 1, action: "submitted", created_at: T1 },
      { id: 2, action: "member_added", created_at: T2 },
      { id: 3, action: "maturity_changed", created_at: T3 },
    ];
    const result = await getProductStatusBar(PRODUCT_ID);
    expect(result).toMatchObject({ ok: true, data: { last_action_at: T3 } });
  });

  it("aynı anda iki kayıt varsa id'si büyük olan seçilir; kayıt yoksa tarih null", async () => {
    log_rows = [
      { id: 1, action: "created", created_at: T1 },
      { id: 2, action: "member_added", created_at: T1 },
    ];
    expect(await getProductStatusBar(PRODUCT_ID)).toMatchObject({
      data: { last_action_at: T1 },
    });
    log_rows = [];
    expect(await getProductStatusBar(PRODUCT_ID)).toMatchObject({
      data: { last_action_at: null },
    });
  });
});

describe("getProductStatusBar · kaldırma tarihi", () => {
  it("kaldırma tarihi son 'unpublished' kaydındandır; genel son işlem daha yeni olabilir", async () => {
    product_row = product("unpublished", { unpublish_reason: "Lisans ihlali." });
    log_rows = [
      { id: 1, action: "unpublished", created_at: T1 },
      { id: 2, action: "unpublished", created_at: T2 },
      { id: 3, action: "member_added", created_at: T3 },
    ];
    const result = await getProductStatusBar(PRODUCT_ID);
    expect(result).toMatchObject({
      ok: true,
      data: {
        last_action_at: T3,
        unpublish: { reason: "Lisans ihlali.", at: T2 },
      },
    });
  });

  it("unpublished olmayan üründe kaldırma bilgisi yoktur", async () => {
    log_rows = [{ id: 1, action: "unpublished", created_at: T1 }];
    const result = await getProductStatusBar(PRODUCT_ID);
    expect(result).toMatchObject({ ok: true, data: { unpublish: null } });
  });
});

describe("getProductStatusBar · arşiv bildirimi (AC-2.5.1-04)", () => {
  const open = (status: string) =>
    vi.mocked(getOpenRevision).mockResolvedValue({
      ok: true,
      data: { status },
    } as Awaited<ReturnType<typeof getOpenRevision>>);

  it("arşivli üründe Taslak revizyon varsa bildirim son 'archived' zamanını taşır", async () => {
    product_row = product("archived");
    open("draft");
    log_rows = [
      { id: 1, action: "archived", created_at: T1 },
      { id: 2, action: "member_added", created_at: T2 },
    ];
    expect(await getProductStatusBar(PRODUCT_ID)).toMatchObject({
      data: { archive_notice: { at: T1 } },
    });
  });

  it("Taslak revizyon yoksa bildirim yoktur", async () => {
    product_row = product("archived");
    vi.mocked(getOpenRevision).mockResolvedValue({ ok: true, data: null });
    log_rows = [{ id: 1, action: "archived", created_at: T1 }];
    expect(await getProductStatusBar(PRODUCT_ID)).toMatchObject({
      data: { archive_notice: null },
    });
  });
});

describe("getProductStatusBar · hata ve bulunamama", () => {
  it("işlem kaydı okunamazsa Result hatası döner", async () => {
    log_error = { message: "boom" };
    const result = await getProductStatusBar(PRODUCT_ID);
    expect(result).toEqual({ ok: false, error: "Ürünün işlem tarihi şu an okunamadı." });
  });

  it("ürün yoksa ya da id geçersizse null döner", async () => {
    product_row = null;
    expect(await getProductStatusBar(PRODUCT_ID)).toEqual({ ok: true, data: null });
    expect(await getProductStatusBar("gecersiz")).toEqual({ ok: true, data: null });
  });
});

describe("getProductStatusBar · ret kararı: kim ve ne zaman (AC-2.3.2-03)", () => {
  const ACTOR = "00000000-0000-4000-8000-0000000000bb";

  it("geri çevrilmiş taslakta son 'rejected' kaydının actor_id ve zamanı taşınır", async () => {
    product_row = product("draft", {
      rejection_reason: "Açıklama yetersiz.",
      rejected_fields: ["summary"],
    });
    log_rows = [
      { id: 1, action: "rejected", created_at: T1, actor_id: "eski" },
      { id: 2, action: "rejected", created_at: T2, actor_id: ACTOR },
      { id: 3, action: "member_added", created_at: T3, actor_id: "baska" },
    ];
    const result = await getProductStatusBar(PRODUCT_ID);
    expect(result).toMatchObject({
      ok: true,
      data: {
        rejection: {
          reason: "Açıklama yetersiz.",
          fields: ["summary"],
          decision: { actor_id: ACTOR, at: T2 },
        },
      },
    });
  });

  it("ret kaydı yoksa ya da okunamazsa gerekçe yine döner, karar null", async () => {
    product_row = product("draft", { rejection_reason: "Açıklama yetersiz." });
    log_rows = [{ id: 1, action: "created", created_at: T1 }];
    expect(await getProductStatusBar(PRODUCT_ID)).toMatchObject({
      data: { rejection: { reason: "Açıklama yetersiz.", decision: null } },
    });
  });

  it("gerekçesiz taslakta ret ve karar yoktur", async () => {
    log_rows = [{ id: 1, action: "rejected", created_at: T1, actor_id: ACTOR }];
    expect(await getProductStatusBar(PRODUCT_ID)).toMatchObject({ data: { rejection: null } });
  });

  it("geri çevrilen güncellemede o revizyonun 'revision_rejected' kaydı kullanılır", async () => {
    const revisions = await import("./revision-queries");
    const REVISION_ID = "00000000-0000-4000-8000-000000000021";
    vi.mocked(revisions.getOpenRevision).mockResolvedValue({ ok: true, data: null });
    vi.mocked(revisions.getLatestRejectedRevision).mockResolvedValue({
      ok: true,
      data: {
        id: REVISION_ID,
        product_id: PRODUCT_ID,
        rejection_reason: "Özet yetersiz.",
        rejected_fields: ["summary"],
        decided_at: T2,
      },
    });
    product_row = product("published");
    log_rows = [
      {
        id: 1,
        action: "revision_rejected",
        created_at: T3,
        actor_id: "baska",
        revision_id: "baska-revizyon",
      },
      {
        id: 2,
        action: "revision_rejected",
        created_at: T2,
        actor_id: ACTOR,
        revision_id: REVISION_ID,
      },
      { id: 3, action: "rejected", created_at: T3, actor_id: "ilk-basvuru" },
    ];
    const result = await getProductStatusBar(PRODUCT_ID);
    expect(result).toMatchObject({
      ok: true,
      data: {
        revision: {
          open_status: null,
          last_rejection: { reason: "Özet yetersiz.", decision: { actor_id: ACTOR, at: T2 } },
        },
      },
    });
  });
});
