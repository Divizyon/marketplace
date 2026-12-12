// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";
import { P1, P2, SELECTION_ID } from "./__fixtures__/selection";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { READ_ERROR, read_stage_extras, type Db } from "./stage-data";

const fake = fake_db();
const db = () => fake.client as unknown as Db;

beforeEach(() => fake.reset());

describe("read_stage_extras", () => {
  it("ürün kısa kodu ve vitrin özeti; özet yalnızca istenen ürünler için", async () => {
    fake.rows("selection_products", [
      { product_id: P1, short_code: "HK2M3N4P" },
      { product_id: P2, short_code: "HK2M3N5P" },
    ]);
    fake.rows("public_products", [{ id: P1, summary: "Özet" }]);
    const result = await read_stage_extras(db(), SELECTION_ID, [P1]);
    if (!result.ok) throw new Error("veri bekleniyordu");
    expect(result.data.short_codes.get(P1)).toBe("HK2M3N4P");
    expect(result.data.summaries.get(P1)).toBe("Özet");
    expect(fake.called("public_products")[0].filters).toEqual([["in", "id", [P1]]]);
    expect(fake.called("selection_products")[0].filters).toEqual([
      ["eq", "selection_id", SELECTION_ID],
    ]);
  });

  it("ürün yoksa sorgu yapmaz; okuma hatasında genel hata", async () => {
    expect((await read_stage_extras(db(), SELECTION_ID, [])).ok).toBe(true);
    expect(fake.calls).toHaveLength(0);
    fake.set("public_products", { data: null, error: { code: "XX000", message: "x" } });
    expect(await read_stage_extras(db(), SELECTION_ID, [P1])).toEqual({
      ok: false,
      error: READ_ERROR,
    });
  });
});
