import { beforeEach, describe, expect, it, vi } from "vitest";
import { listPeriods } from "./queries";
import { PERIOD_LIST_ERROR } from "./types";

vi.mock("server-only", () => ({}));

type QueryResult = { data: unknown; error: { message: string } | null };

const record = {
  schema: "",
  table: "",
  select: "",
  order: [] as [string, object][],
};
let result: QueryResult = { data: [], error: null };

function makeSupabase() {
  const builder = {
    select(columns: string) {
      record.select = columns;
      return builder;
    },
    order(column: string, options: object) {
      record.order.push([column, options]);
      return builder;
    },
    then(resolve: (value: QueryResult) => unknown) {
      return Promise.resolve(result).then(resolve);
    },
  };
  return {
    schema: (schemaName: string) => {
      record.schema = schemaName;
      return {
        from: (table: string) => {
          record.table = table;
          return builder;
        },
      };
    },
  } as unknown as Parameters<typeof listPeriods>[0];
}

beforeEach(() => {
  record.schema = "";
  record.table = "";
  record.select = "";
  record.order = [];
  result = { data: [], error: null };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("listPeriods", () => {
  it("public_periods'tan en yeni başlangıç önce okur", async () => {
    await listPeriods(makeSupabase());

    expect(record.schema).toBe("marketplace");
    expect(record.table).toBe("public_periods");
    expect(record.select).toBe("id, name, starts_on, ends_on, is_current");
    expect(record.order).toEqual([["starts_on", { ascending: false }]]);
  });

  it("satırları sırayı koruyarak döndürür, eksik satırı atlar", async () => {
    result = {
      data: [
        {
          id: "p2",
          name: "2026 Güz",
          starts_on: "2026-09-01",
          ends_on: "2027-01-31",
          is_current: true,
        },
        { id: null, name: null, starts_on: null, ends_on: null, is_current: null },
        {
          id: "p1",
          name: "2025",
          starts_on: "2025-01-01",
          ends_on: "2025-12-31",
          is_current: null,
        },
      ],
      error: null,
    };

    await expect(listPeriods(makeSupabase())).resolves.toEqual({
      ok: true,
      data: [
        {
          id: "p2",
          name: "2026 Güz",
          starts_on: "2026-09-01",
          ends_on: "2027-01-31",
          is_current: true,
        },
        {
          id: "p1",
          name: "2025",
          starts_on: "2025-01-01",
          ends_on: "2025-12-31",
          is_current: false,
        },
      ],
    });
  });

  it("sorgu hatasında loglar ve fail döner", async () => {
    result = { data: null, error: { message: "permission denied" } };

    await expect(listPeriods(makeSupabase())).resolves.toEqual({
      ok: false,
      error: PERIOD_LIST_ERROR,
    });
    expect(console.error).toHaveBeenCalled();
  });
});
