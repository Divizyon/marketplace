import { beforeEach, describe, expect, it, vi } from "vitest";
import { listReviewQueue } from "./queue-queries";

vi.mock("server-only", () => ({}));

type QueryResult = { data: unknown; error: { message: string } | null };
type CallRecord = {
  schema: string;
  table: string;
  select: string;
  eq: [string, unknown][];
  in: [string, unknown[]][];
  order: [string, object][];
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
    order(column: string, options: object) {
      record.order.push([column, options]);
      return builder;
    },
    then(resolve: (value: QueryResult) => unknown) {
      const key =
        tableName === "products" && record.in.length > 0
          ? `${schemaName}.products:in`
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
