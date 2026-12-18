import { beforeEach, describe, expect, it, vi } from "vitest";

type Response = { data: unknown; error: { message: string } | null };

const { responses, calls } = vi.hoisted(() => ({
  responses: new Map<string, Response>(),
  calls: [] as { table: string; columns?: string }[],
}));

function chain(table: string) {
  const call: { table: string; columns?: string } = { table };
  calls.push(call);
  const builder = {
    select(columns: string) {
      call.columns = columns;
      return builder;
    },
    eq: () => builder,
    order: () => builder,
    limit: () => builder,
    then: (resolve: (value: Response) => unknown) =>
      resolve(responses.get(table) ?? { data: [], error: null }),
  };
  return builder;
}

vi.mock("server-only", () => ({}));
vi.mock("./engagement-db", () => ({ engagementDb: async () => ({ from: chain }) }));

const { listProductComments } = await import("./comments");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  responses.clear();
  calls.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("listProductComments (T-154)", () => {
  it("girişsiz: yalnız herkese açık görünümü okur, kendi yorumları sorgulanmaz", async () => {
    responses.set("public_product_comments", {
      data: [
        {
          id: "c1",
          body: "Onaylı",
          created_at: "2026-12-17T10:00:00Z",
          author_name: null,
          author_surname: null,
        },
      ],
      error: null,
    });

    const result = await listProductComments(PRODUCT_ID, false);

    expect(result).toEqual({
      ok: true,
      data: {
        approved: [
          {
            id: "c1",
            body: "Onaylı",
            createdAt: "2026-12-17T10:00:00Z",
            authorName: "Divizyon katılımcısı",
          },
        ],
        own: [],
      },
    });
    expect(calls.map((c) => c.table)).toEqual(["public_product_comments"]);
  });

  it("hiçbir sorgu e-posta ya da yorumu karara bağlayanı istemez", async () => {
    await listProductComments(PRODUCT_ID, true);
    for (const call of calls) {
      expect(call.columns).not.toMatch(/email|reviewed_by|author_id/);
    }
  });

  it("girişli: kendi yorumları gelir; gerekçe yalnız reddedilende taşınır", async () => {
    responses.set("product_comments", {
      data: [
        {
          id: "p",
          body: "Bekleyen",
          created_at: "2026-12-18T10:00:00Z",
          status: "pending",
          reject_reason: null,
        },
        {
          id: "r",
          body: "Reddedilen",
          created_at: "2026-12-16T10:00:00Z",
          status: "rejected",
          reject_reason: "Konu dışı",
        },
      ],
      error: null,
    });

    const result = await listProductComments(PRODUCT_ID, true);

    expect(result.ok && result.data.own).toEqual([
      {
        id: "p",
        body: "Bekleyen",
        createdAt: "2026-12-18T10:00:00Z",
        status: "pending",
        rejectReason: null,
      },
      {
        id: "r",
        body: "Reddedilen",
        createdAt: "2026-12-16T10:00:00Z",
        status: "rejected",
        rejectReason: "Konu dışı",
      },
    ]);
  });

  it("onaylılar okunamazsa hata döner; kendi yorumları okunamazsa onaylılar yine gelir", async () => {
    responses.set("product_comments", { data: null, error: { message: "boom" } });
    const partial = await listProductComments(PRODUCT_ID, true);
    expect(partial).toEqual({ ok: true, data: { approved: [], own: [] } });

    responses.set("public_product_comments", { data: null, error: { message: "boom" } });
    await expect(listProductComments(PRODUCT_ID, false)).resolves.toEqual({
      ok: false,
      error: "Yorumlar şu an yüklenemiyor.",
    });
  });
});
