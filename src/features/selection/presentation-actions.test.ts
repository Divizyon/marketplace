// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";
import {
  HIDDEN,
  P1,
  PRODUCT_ROWS,
  SELECTION_ID,
  VERSION,
  presentation_row,
} from "./__fixtures__/selection";

const { db, requireProgramTeam } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));

import {
  get_public_status,
  save_presentation_end,
  save_presentation_start,
  save_presentation_state,
} from "./presentation-actions";

const fake = fake_db();
const NEW_VERSION = "2026-12-14T10:00:05.000+00:00";

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
  fake.rows("selection_presentations", [presentation_row()]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("save_presentation_state (koşullu yazım)", () => {
  it("yetki kontrolünü önce yapar; Program Ekibi değilse yazmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Bu sayfa yalnızca Program Ekibine açıktır."));
    await expect(save_presentation_state(SELECTION_ID, VERSION, "live", P1)).rejects.toThrow();
    expect(fake.calls).toHaveLength(0);
  });

  it("sürümü RPC'ye geçirir, yeni sürümü istemciye döner", async () => {
    fake.rows("set_selection_presentation_state", NEW_VERSION);
    expect(await save_presentation_state(SELECTION_ID, VERSION, "live", P1)).toEqual({
      ok: true,
      version: NEW_VERSION,
    });
    expect(fake.called("set_selection_presentation_state")[0].args).toEqual({
      p_selection_id: SELECTION_ID,
      p_updated_at: VERSION,
      p_phase: "live",
      p_product_id: P1,
    });
  });

  it("ürünsüz aşamada ürün null gider", async () => {
    fake.rows("set_selection_presentation_state", NEW_VERSION);
    await save_presentation_state(SELECTION_ID, VERSION, "closing", null);
    expect(fake.called("set_selection_presentation_state")[0].args).toMatchObject({
      p_phase: "closing",
      p_product_id: null,
    });
  });

  it("null (sürüm değişmiş) gelirse güncel kaydı okuyup döner", async () => {
    fake.rows("set_selection_presentation_state", null);
    const result = await save_presentation_state(SELECTION_ID, "eski", "live", P1);
    expect(result).toMatchObject({
      ok: false,
      reason: "stale",
      current: { version: VERSION, state: { phase: "live", current_product_id: P1 } },
    });
  });

  it("23514 product_not_public: ürün atlanacak diye döner", async () => {
    fake.set("set_selection_presentation_state", {
      data: null,
      error: { code: "23514", hint: "product_not_public", message: "x" },
    });
    expect(await save_presentation_state(SELECTION_ID, VERSION, "live", P1)).toEqual({
      ok: false,
      reason: "product_not_public",
      product_id: P1,
    });
  });

  it.each([
    ["42501", undefined],
    ["22023", "invalid_phase"],
    ["23514", "product_not_in_selection"],
  ])("%s hatası reddedildi döner", async (code, hint) => {
    fake.set("set_selection_presentation_state", {
      data: null,
      error: { code, hint, message: "x" },
    });
    expect(await save_presentation_state(SELECTION_ID, VERSION, "live", P1)).toEqual({
      ok: false,
      reason: "rejected",
    });
  });

  it("beklenmeyen hata fırlatılır (istemci yeniden dener)", async () => {
    fake.set("set_selection_presentation_state", { data: null, error: { message: "timeout" } });
    await expect(save_presentation_state(SELECTION_ID, VERSION, "live", P1)).rejects.toThrow();
  });

  it.each([
    ["biçimsiz seçki", "yok", VERSION, "live", P1],
    ["live'da ürünsüz", SELECTION_ID, VERSION, "live", null],
    ["açılışta ürünle", SELECTION_ID, VERSION, "opening", P1],
    ["ended (bitirme ayrı action)", SELECTION_ID, VERSION, "ended", null],
    ["bilinmeyen aşama", SELECTION_ID, VERSION, "not_started", null],
    ["biçimsiz ürün", SELECTION_ID, VERSION, "live", "p1"],
    ["biçimsiz sürüm", SELECTION_ID, 42, "live", P1],
  ])("%s RPC'ye gitmeden reddedilir", async (_, id, version, phase, product) => {
    expect(await save_presentation_state(id, version, phase, product)).toEqual({
      ok: false,
      reason: "rejected",
    });
    expect(fake.calls).toHaveLength(0);
  });
});

describe("save_presentation_start", () => {
  it("kayıt yokken null sürümle başlatır, güncel kaydı döner", async () => {
    fake.rows("start_selection_presentation", VERSION);
    const result = await save_presentation_start(SELECTION_ID, null);
    expect(fake.called("start_selection_presentation")[0].args).toEqual({
      p_selection_id: SELECTION_ID,
      p_updated_at: null,
    });
    expect(result).toMatchObject({
      ok: true,
      snapshot: { version: VERSION, started_at: presentation_row().started_at },
    });
  });

  it("null gelirse güncel kayıtla stale döner", async () => {
    fake.rows("start_selection_presentation", null);
    expect(await save_presentation_start(SELECTION_ID, "eski")).toMatchObject({
      ok: false,
      reason: "stale",
      current: { version: VERSION },
    });
  });
});

describe("save_presentation_end", () => {
  it("sürümle bitirir; null'da güncel kaydı döner", async () => {
    fake.rows("end_selection_presentation", NEW_VERSION);
    expect(await save_presentation_end(SELECTION_ID, VERSION)).toEqual({
      ok: true,
      version: NEW_VERSION,
    });
    fake.rows("end_selection_presentation", null);
    expect(await save_presentation_end(SELECTION_ID, "eski")).toMatchObject({
      reason: "stale",
      current: { version: VERSION },
    });
  });
});

describe("get_public_status (AC-4.2.5-04)", () => {
  it("yalnızca ürün → vitrinde mi haritası döner; not dönmez", async () => {
    fake.rows("list_selection_products", PRODUCT_ROWS);
    const status = await get_public_status(SELECTION_ID);
    expect(status).toMatchObject({ [P1]: true, [HIDDEN]: false });
    expect(Object.values(status!).every((v) => typeof v === "boolean")).toBe(true);
    expect(JSON.stringify(status)).not.toContain("Canlı demo");
  });

  it("yetkisizse okumaz; biçimsiz kimlikte ve okuma hatasında null", async () => {
    expect(await get_public_status("yok")).toBeNull();
    fake.set("list_selection_products", { data: null, error: { code: "XX000", message: "x" } });
    expect(await get_public_status(SELECTION_ID)).toBeNull();
    requireProgramTeam.mockRejectedValue(new Error("yetki"));
    fake.reset();
    await expect(get_public_status(SELECTION_ID)).rejects.toThrow();
    expect(fake.calls).toHaveLength(0);
  });
});
