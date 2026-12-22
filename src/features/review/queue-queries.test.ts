import { beforeEach, describe, expect, it, vi } from "vitest";
import { listReviewQueue, read_waiting_queue } from "./queue-queries";

vi.mock("server-only", () => ({}));

const SESSION_USER = "00000000-0000-4000-8000-0000000000aa";
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: SESSION_USER }) }));

const { canViewProgramPanel } = vi.hoisted(() => ({ canViewProgramPanel: vi.fn() }));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel }));

const { listStartedSprints } = vi.hoisted(() => ({ listStartedSprints: vi.fn() }));
vi.mock("@/shared/sprints/queries", () => ({ listStartedSprints }));

const SPRINT_4 = {
  id: 4,
  name: "Sprint 4",
  iteration_name: "İterasyon 4",
  starts_on: "2026-12-07",
  ends_on: "2026-12-13",
  label: "Sprint 4",
};
const SPRINT_3 = {
  id: 3,
  name: "Sprint 3",
  iteration_name: "İterasyon 3",
  starts_on: "2026-11-30",
  ends_on: "2026-12-06",
  label: "Sprint 3",
};

type QueryResult = { data: unknown; error: { message: string } | null };
type CallRecord = {
  schema: string;
  table: string;
  select: string;
  eq: [string, unknown][];
  in: [string, unknown[]][];
  order: [string, object][];
  or: string[];
};

const calls: CallRecord[] = [];
const responders = new Map<string, () => QueryResult>();

function makeQuery(schemaName: string, tableName: string) {
  const record: CallRecord = {
    schema: schemaName,
    table: tableName,
    select: "",
    eq: [],
    in: [],
    order: [],
    or: [],
  };
  calls.push(record);

  const builder = {
    select(columns: string) {
      record.select = columns;
      return builder;
    },
    eq(column: string, value: unknown) {
      record.eq.push([column, value]);
      return builder;
    },
    in(column: string, values: unknown[]) {
      record.in.push([column, values]);
      return builder;
    },
    or(filter: string) {
      record.or.push(filter);
      return builder;
    },
    order(column: string, options: object) {
      record.order.push([column, options]);
      return builder;
    },
    then(resolve: (value: QueryResult) => unknown) {
      const key =
        tableName === "products" && record.in.length > 0
          ? `${schemaName}.products:in`
          : tableName === "product_members" && record.eq.some(([column]) => column === "user_id")
            ? `${schemaName}.product_members:own`
            : `${schemaName}.${tableName}`;
      const result = responders.get(key)?.() ?? { data: [], error: null };
      return Promise.resolve(result).then(resolve);
    },
  };
  return builder;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: (schemaName: string) => ({
      from: (tableName: string) => makeQuery(schemaName, tableName),
    }),
  }),
}));

const PRODUCT_1 = "00000000-0000-4000-8000-000000000001";
const PRODUCT_2 = "00000000-0000-4000-8000-000000000002";
const REVISION_2 = "00000000-0000-4000-8000-000000000022";
const USER_1 = "00000000-0000-4000-8000-000000000101";
const USER_2 = "00000000-0000-4000-8000-000000000102";

beforeEach(() => {
  calls.length = 0;
  responders.clear();
  canViewProgramPanel.mockReset().mockResolvedValue(true);
  listStartedSprints.mockReset();
  listStartedSprints.mockResolvedValue({ ok: true, data: [SPRINT_4, SPRINT_3] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("listReviewQueue", () => {
  it("iki kaynaktan yalnızca seçili kolonları okur (select('*') yok) ve en eskiden yeniye döner", async () => {
    responders.set("marketplace.sources", () => ({
      data: [
        { code: "program", label: "Program" },
        { code: "hackathon", label: "Hackathon" },
      ],
      error: null,
    }));
    responders.set("marketplace.products", () => ({
      data: [
        {
          id: PRODUCT_1,
          name: "Örnek Yeni Ürün",
          published_at: "2026-12-01T09:00:00Z",
          maturity: "beta",
          source: "program",
          sprint_id: 4,
          status: "pending_review",
          submitted_at: "2026-12-03T10:00:00Z",
          updated_at: "2026-12-03T10:00:00Z",
        },
      ],
      error: null,
    }));
    responders.set("marketplace.product_revisions", () => ({
      data: [
        {
          id: REVISION_2,
          product_id: PRODUCT_2,
          status: "pending",
          submitted_at: "2026-12-01T10:00:00Z",
          updated_at: "2026-12-01T10:00:00Z",
        },
      ],
      error: null,
    }));
    responders.set("marketplace.products:in", () => ({
      data: [
        {
          id: PRODUCT_2,
          name: "Örnek Revizyon Ürünü",
          maturity: "live",
          source: "hackathon",
          sprint_id: null,
          status: "published",
          is_deleted: false,
        },
      ],
      error: null,
    }));
    responders.set("marketplace.product_members", () => ({
      data: [
        { product_id: PRODUCT_1, user_id: USER_1 },
        { product_id: PRODUCT_2, user_id: USER_2 },
      ],
      error: null,
    }));
    responders.set("ortak.users", () => ({
      data: [
        { id: USER_1, name: "Ada", surname: "Kaya" },
        { id: USER_2, name: "Ege", surname: "Demir" },
      ],
      error: null,
    }));

    const result = await listReviewQueue();

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.sources).toEqual([
      { code: "program", label: "Program" },
      { code: "hackathon", label: "Hackathon" },
    ]);
    expect(
      result.data.items.map((item) => [item.kind, item.name, item.ownerUserId, item.ownerName]),
    ).toEqual([
      ["revision", "Örnek Revizyon Ürünü", USER_2, "Ege Demir"],
      ["new_submission", "Örnek Yeni Ürün", USER_1, "Ada Kaya"],
    ]);
    expect(result.data.items.map((item) => [item.sprintId, item.sprintLabel])).toEqual([
      [null, null],
      [4, "Sprint 4"],
    ]);
    expect(result.data.sprints).toEqual([SPRINT_4, SPRINT_3]);
    expect(result.data.filter).toEqual({});
    expect(result.data.items.find((item) => item.productId === PRODUCT_1)?.isResubmission).toBe(
      true,
    );
    expect(result.data.owners).toEqual([
      { userId: USER_1, label: "Ada Kaya" },
      { userId: USER_2, label: "Ege Demir" },
    ]);

    for (const call of calls) {
      expect(call.select).not.toContain("*");
    }

    const pendingProductsCall = calls.find(
      (c) => c.schema === "marketplace" && c.table === "products" && c.in.length === 0,
    );
    expect(pendingProductsCall?.select).toContain("sprint_id");
    const revisionProductsCall = calls.find(
      (c) => c.schema === "marketplace" && c.table === "products" && c.in.length > 0,
    );
    expect(revisionProductsCall?.select).toContain("sprint_id");
    expect(pendingProductsCall?.eq).toEqual([
      ["status", "pending_review"],
      ["is_deleted", false],
    ]);

    const revisionsCall = calls.find(
      (c) => c.schema === "marketplace" && c.table === "product_revisions",
    );
    expect(revisionsCall?.eq).toEqual([["status", "pending"]]);

    const membersCall = calls.find(
      (c) => c.schema === "marketplace" && c.table === "product_members",
    );
    expect(membersCall?.eq).toEqual([["is_owner", true]]);
  });

  it("status=pending_review filtresinde product_revisions tablosunu sorgulamaz", async () => {
    await listReviewQueue({ status: "pending_review" });

    expect(calls.some((c) => c.table === "product_revisions")).toBe(false);
    expect(calls.some((c) => c.table === "products")).toBe(true);
  });

  it("status=revision filtresinde pending_review ürünlerini sorgulamaz", async () => {
    await listReviewQueue({ status: "revision" });

    expect(calls.some((c) => c.table === "product_revisions")).toBe(true);
    expect(calls.some((c) => c.table === "products")).toBe(false);
  });

  it("ortak.users okunamazsa kuyruğu kırmaz, sahip adını boş bırakır ama kimliğini korur", async () => {
    responders.set("marketplace.products", () => ({
      data: [
        {
          id: PRODUCT_1,
          name: "Örnek Ürün",
          maturity: "demo",
          source: null,
          status: "pending_review",
          submitted_at: "2026-12-03T10:00:00Z",
          updated_at: "2026-12-03T10:00:00Z",
        },
      ],
      error: null,
    }));
    responders.set("marketplace.product_members", () => ({
      data: [{ product_id: PRODUCT_1, user_id: USER_1 }],
      error: null,
    }));
    responders.set("ortak.users", () => ({
      data: null,
      error: { message: "permission denied" },
    }));

    const result = await listReviewQueue();

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.items[0]?.ownerName).toBeNull();
    expect(result.data.items[0]?.ownerUserId).toBe(USER_1);
    expect(result.data.owners).toEqual([{ userId: USER_1, label: "Adı görüntülenemiyor" }]);
  });

  it("owner filtresiyle yalnızca o Ürün Sahibi'nin satırlarını döner", async () => {
    responders.set("marketplace.products", () => ({
      data: [
        {
          id: PRODUCT_1,
          name: "Birinci",
          maturity: "demo",
          source: null,
          status: "pending_review",
          submitted_at: "2026-12-03T10:00:00Z",
          updated_at: "2026-12-03T10:00:00Z",
        },
        {
          id: PRODUCT_2,
          name: "İkinci",
          maturity: "demo",
          source: null,
          status: "pending_review",
          submitted_at: "2026-12-04T10:00:00Z",
          updated_at: "2026-12-04T10:00:00Z",
        },
      ],
      error: null,
    }));
    responders.set("marketplace.product_members", () => ({
      data: [
        { product_id: PRODUCT_1, user_id: USER_1 },
        { product_id: PRODUCT_2, user_id: USER_2 },
      ],
      error: null,
    }));
    responders.set("ortak.users", () => ({
      data: [
        { id: USER_1, name: "Ada", surname: "Kaya" },
        { id: USER_2, name: "Ege", surname: "Demir" },
      ],
      error: null,
    }));

    const result = await listReviewQueue({ owner: USER_2 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.items.map((item) => item.name)).toEqual(["İkinci"]);
    expect(result.data.owners.map((owner) => owner.userId)).toEqual([USER_1, USER_2]);
  });

  it("ana sorgu hatasında kullanıcı dostu hata döner", async () => {
    responders.set("marketplace.products", () => ({
      data: null,
      error: { message: "connection failed" },
    }));

    await expect(listReviewQueue()).resolves.toEqual({
      ok: false,
      error: "İnceleme kuyruğu şu an yüklenemiyor.",
    });
  });
});

describe("listReviewQueue · sprint filtresi (T-018 · TS-F2.1-005, 008)", () => {
  function respondWithTwoProducts() {
    responders.set("marketplace.products", () => ({
      data: [
        {
          id: PRODUCT_1,
          name: "Sprintli",
          maturity: null,
          source: "program",
          sprint_id: 4,
          status: "pending_review",
          submitted_at: "2026-12-03T10:00:00Z",
          updated_at: "2026-12-03T10:00:00Z",
        },
        {
          id: PRODUCT_2,
          name: "Sprintsiz",
          maturity: null,
          source: "program",
          sprint_id: null,
          status: "pending_review",
          submitted_at: "2026-12-04T10:00:00Z",
          updated_at: "2026-12-04T10:00:00Z",
        },
      ],
      error: null,
    }));
  }

  it("başlamış sprint listesindeki kimlikle filtreler", async () => {
    respondWithTwoProducts();

    const result = await listReviewQueue({ sprint: 4 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.items.map((item) => item.name)).toEqual(["Sprintli"]);
    expect(result.data.filter).toEqual({ sprint: 4 });
  });

  it("listede olmayan sprint kimliğini yok sayar; tüm satırlar döner", async () => {
    respondWithTwoProducts();

    const result = await listReviewQueue({ sprint: 99, source: "program" });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.items.map((item) => item.name)).toEqual(["Sprintli", "Sprintsiz"]);
    expect(result.data.filter).toEqual({ source: "program" });
  });

  it("sprint listesi okunamazsa kuyruk yine yüklenir, sprints null ve filtre yok sayılır", async () => {
    respondWithTwoProducts();
    listStartedSprints.mockResolvedValue({ ok: false, error: "Sprint listesi şu an okunamadı." });

    const result = await listReviewQueue({ sprint: 4 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sprints).toBeNull();
    expect(result.data.filter).toEqual({});
    expect(result.data.items.map((item) => [item.name, item.sprintLabel])).toEqual([
      ["Sprintli", null],
      ["Sprintsiz", null],
    ]);
  });

  describe("kendi ekibi rozeti (PO 10 Ara · T-002)", () => {
    function seedQueue() {
      responders.set("marketplace.products", () => ({
        data: [
          {
            id: PRODUCT_1,
            name: "Kendi Ürünüm",
            published_at: null,
            maturity: "beta",
            source: "program",
            sprint_id: null,
            status: "pending_review",
            submitted_at: "2026-12-03T10:00:00Z",
            updated_at: "2026-12-03T10:00:00Z",
          },
          {
            id: PRODUCT_2,
            name: "Başka Ürün",
            published_at: null,
            maturity: "beta",
            source: "program",
            sprint_id: null,
            status: "pending_review",
            submitted_at: "2026-12-04T10:00:00Z",
            updated_at: "2026-12-04T10:00:00Z",
          },
        ],
        error: null,
      }));
      responders.set("marketplace.product_members", () => ({
        data: [
          { product_id: PRODUCT_1, user_id: USER_1 },
          { product_id: PRODUCT_2, user_id: USER_2 },
        ],
        error: null,
      }));
    }

    it("oturumdaki kişinin üyelikleri isOwnTeam'e yansır; sahip okuması değişmez", async () => {
      seedQueue();
      responders.set("marketplace.product_members:own", () => ({
        data: [{ product_id: PRODUCT_1 }],
        error: null,
      }));

      const result = await listReviewQueue();
      if (!result.ok) throw new Error("kuyruk yüklenemedi");
      expect(result.data.items.map((item) => [item.productId, item.isOwnTeam])).toEqual([
        [PRODUCT_1, true],
        [PRODUCT_2, false],
      ]);
      expect(result.data.items.map((item) => item.ownerUserId)).toEqual([USER_1, USER_2]);

      const own = calls.find(
        (c) => c.table === "product_members" && c.eq.some(([column]) => column === "user_id"),
      );
      expect(own?.select).toBe("product_id");
      expect(own?.eq).toEqual([["user_id", SESSION_USER]]);
      expect(own?.in).toEqual([["product_id", [PRODUCT_1, PRODUCT_2]]]);
    });

    it("üyelik okunamazsa kuyruk kırılmaz, rozet gösterilmez", async () => {
      seedQueue();
      responders.set("marketplace.product_members:own", () => ({
        data: null,
        error: { message: "rls" },
      }));

      const result = await listReviewQueue();
      if (!result.ok) throw new Error("kuyruk yüklenemedi");
      expect(result.data.items.every((item) => item.isOwnTeam === false)).toBe(true);
    });
  });
});

describe("listReviewQueue · arama (CU-z8r3fee69f)", () => {
  const SEARCH = 'name.imatch."[iIıİ]stanbul",slug.imatch."[iIıİ]stanbul"';

  it("q yoksa or süzgeci eklenmez", async () => {
    await listReviewQueue({});
    expect(calls.every((call) => call.or.length === 0)).toBe(true);
  });

  it("q hem yeni başvuru hem revizyon ürünleri sorgusuna Türkçe uyumlu süzgeç olarak gider", async () => {
    responders.set("marketplace.product_revisions", () => ({
      data: [
        {
          id: REVISION_2,
          product_id: PRODUCT_2,
          status: "pending",
          submitted_at: "2026-12-01T10:00:00Z",
          updated_at: "2026-12-01T10:00:00Z",
        },
      ],
      error: null,
    }));
    await listReviewQueue({ q: "İstanbul" });

    const products = calls.filter((call) => call.table === "products");
    expect(products).toHaveLength(2);
    expect(products.map((call) => call.or)).toEqual([[SEARCH], [SEARCH]]);
  });

  it("yalnız güncelleme başvuruları seçiliyken yeni başvuru sorgusu çalışmaz", async () => {
    await listReviewQueue({ q: "x", status: "revision" });
    expect(calls.some((call) => call.table === "products" && call.or.length > 0)).toBe(false);
  });
});

describe("read_waiting_queue · karşılama kartı (T-198)", () => {
  const product = (id: string, name: string, is_deleted = false) => ({
    id,
    name,
    maturity: "beta",
    source: null,
    sprint_id: null,
    status: "published",
    is_deleted,
  });
  const revision = (id: string, product_id: string, day: string, products: unknown) => ({
    id,
    product_id,
    status: "pending",
    submitted_at: `2026-12-${day}T10:00:00Z`,
    updated_at: `2026-12-${day}T10:00:00Z`,
    products,
  });

  it("silinmiş ürünü ve ürünü okunamayan revizyonu saymaz; sayı ve sıra /review ile aynıdır", async () => {
    responders.set("marketplace.products", () => ({
      data: [
        {
          ...product("yeni", "Yeni"),
          status: "pending_review",
          submitted_at: "2026-12-05T10:00:00Z",
          updated_at: "2026-12-05T10:00:00Z",
        },
        // Gönderim tarihi boşsa updated_at kullanılır: en eski bu.
        {
          ...product("tarihsiz", ""),
          status: "pending_review",
          submitted_at: null,
          updated_at: "2026-12-01T10:00:00Z",
        },
      ],
      error: null,
    }));
    responders.set("marketplace.product_revisions", () => ({
      data: [
        revision("r1", "acik", "03", product("acik", "Açık")),
        revision("r2", "silinmis", "02", product("silinmis", "Silinmiş", true)),
        revision("r3", "yok", "02", null),
      ],
      error: null,
    }));
    // /review silinmişi sorguda (is_deleted = false) eler.
    responders.set("marketplace.products:in", () => ({
      data: [product("acik", "Açık")],
      error: null,
    }));

    const panel = await listReviewQueue();
    const waiting = await read_waiting_queue();
    if (!panel.ok || !waiting?.ok) throw new Error("kuyruk yüklenemedi");

    expect(waiting.data.map((item) => item.productId)).toEqual(["tarihsiz", "acik", "yeni"]);
    expect(waiting.data).toHaveLength(panel.data.items.length);
    expect(waiting.data).toEqual(
      panel.data.items.map(({ productId, name, submittedAt }) => ({
        productId,
        name,
        submittedAt,
      })),
    );
  });

  it("Program Ekibi değilse null döner ve kuyruk sorgulanmaz", async () => {
    canViewProgramPanel.mockResolvedValue(false);
    expect(await read_waiting_queue()).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("okuma hatasında fail döner", async () => {
    responders.set("marketplace.product_revisions", () => ({
      data: null,
      error: { message: "rls" },
    }));
    expect((await read_waiting_queue())?.ok).toBe(false);
  });
});
