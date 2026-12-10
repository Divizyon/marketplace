import { beforeEach, describe, expect, it, vi } from "vitest";
import { listStartedSprints } from "./queries";
import { SPRINT_LIST_ERROR } from "./types";

vi.mock("server-only", () => ({}));

type QueryResult = { data: unknown; error: { message: string } | null };

const record = {
  schema: "",
  table: "",
  select: "",
  lte: [] as [string, unknown][],
  order: [] as [string, object][],
};
let result: QueryResult = { data: [], error: null };

function makeSupabase() {
  const builder = {
    select(columns: string) {
      record.select = columns;
      return builder;
    },
    lte(column: string, value: unknown) {
      record.lte.push([column, value]);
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
  } as unknown as Parameters<typeof listStartedSprints>[0];
}

beforeEach(() => {
  record.schema = "";
  record.table = "";
  record.select = "";
  record.lte = [];
  record.order = [];
  result = { data: [], error: null };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("listStartedSprints", () => {
  it("ortak.sprints'ten başlamış sprintleri en yeni başlangıç önce okur", async () => {
    await listStartedSprints(makeSupabase(), new Date("2026-12-10T09:00:00Z"));

    expect(record.schema).toBe("ortak");
    expect(record.table).toBe("sprints");
    expect(record.select).toBe("id, name, starts_on, ends_on, iterations(name)");
    expect(record.lte).toEqual([["starts_on", "2026-12-10"]]);
    expect(record.order).toEqual([
      ["starts_on", { ascending: false }],
      ["id", { ascending: false }],
    ]);
  });

  it("bugün sınırı Istanbul gününe göre (UTC 21:00 ertesi gün)", async () => {
    await listStartedSprints(makeSupabase(), new Date("2026-12-13T21:00:00Z"));
    expect(record.lte).toEqual([["starts_on", "2026-12-14"]]);
  });

  it("satırları etiketleyerek sırayı korur", async () => {
    result = {
      data: [
        {
          id: 4,
          name: "Sprint 4",
          starts_on: "2026-12-07",
          ends_on: "2026-12-13",
          iterations: { name: "İterasyon 4" },
        },
        {
          id: 3,
          name: "Sprint 3",
          starts_on: "2026-11-30",
          ends_on: "2026-12-06",
          iterations: null,
        },
      ],
      error: null,
    };

    const r = await listStartedSprints(makeSupabase());

    expect(r).toEqual({
      ok: true,
      data: [
        {
          id: 4,
          name: "Sprint 4",
          iteration_name: "İterasyon 4",
          starts_on: "2026-12-07",
          ends_on: "2026-12-13",
          label: "Sprint 4",
        },
        {
          id: 3,
          name: "Sprint 3",
          iteration_name: null,
          starts_on: "2026-11-30",
          ends_on: "2026-12-06",
          label: "Sprint 3",
        },
      ],
    });
  });

  it("sorgu hatasında loglar ve fail döner", async () => {
    result = { data: null, error: { message: "permission denied" } };

    await expect(listStartedSprints(makeSupabase())).resolves.toEqual({
      ok: false,
      error: SPRINT_LIST_ERROR,
    });
    expect(console.error).toHaveBeenCalled();
  });
});
