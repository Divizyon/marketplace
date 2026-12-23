import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const listPeriods = vi.fn();
vi.mock("@/shared/periods/queries", () => ({
  listPeriods: (...a: unknown[]) => listPeriods(...a),
}));

import { is_current_period } from "./current_period";

const period = (id: string, is_current: boolean) => ({
  id,
  name: id,
  starts_on: "2026-01-01",
  ends_on: "2026-12-31",
  is_current,
});

describe("is_current_period (T-173)", () => {
  const supabase = {} as Parameters<typeof is_current_period>[0];

  it("dönemsiz ürün güncel değildir, liste okunmaz", async () => {
    expect(await is_current_period(supabase, null)).toEqual({ ok: true, data: false });
    expect(listPeriods).not.toHaveBeenCalled();
  });

  it("yalnızca is_current işaretli dönemi güncel sayar", async () => {
    listPeriods.mockResolvedValue({ ok: true, data: [period("a", true), period("b", false)] });
    expect(await is_current_period(supabase, "a")).toEqual({ ok: true, data: true });
    expect(await is_current_period(supabase, "b")).toEqual({ ok: true, data: false });
    expect(await is_current_period(supabase, "silinmiş")).toEqual({ ok: true, data: false });
  });

  it("liste okunamazsa hatayı iletir", async () => {
    listPeriods.mockResolvedValue({ ok: false, error: "Dönem listesi şu an okunamadı." });
    expect(await is_current_period(supabase, "a")).toEqual({
      ok: false,
      error: "Dönem listesi şu an okunamadı.",
    });
  });
});
