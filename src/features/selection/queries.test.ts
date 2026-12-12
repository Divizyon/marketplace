// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";
import {
  CODE_ROWS,
  HIDDEN,
  P1,
  PRODUCT_ROWS,
  PUBLIC_PRODUCT_ROWS,
  SELECTION_ID,
  VERSION,
  presentation_row,
  selection_row,
  viewer_item,
} from "./__fixtures__/selection";

const { db, requireProgramTeam } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ host: "marketplace.divizyon.dev", "x-forwarded-proto": "https" }),
}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/shared/product-images/signed-urls", () => ({
  signStorageKeys: async (_: unknown, keys: string[]) =>
    new Map(keys.map((k) => [k, `https://storage.example/${k}?token=x`])),
}));

import { get_return_selection, get_selection_viewer, get_stage_data } from "./queries";

const fake = fake_db();

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
  fake.rows("get_selection", [selection_row()]);
  fake.rows("list_selection_products", PRODUCT_ROWS);
  fake.rows("selection_products", CODE_ROWS);
  fake.rows("public_products", PUBLIC_PRODUCT_ROWS);
  fake.rows("selection_presentations", [presentation_row()]);
});

describe("get_stage_data (US-4.2.3)", () => {
  it("önce yetki kontrolü yapar; yetkisizse veri okunmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Bu sayfa yalnızca Program Ekibine açıktır."));
    await expect(get_stage_data(SELECTION_ID)).rejects.toThrow();
    expect(fake.calls).toHaveLength(0);
  });

  it("biçimsiz kimlikte sorgu yapmaz", async () => {
    expect(await get_stage_data("yok")).toEqual({ ok: true, data: null });
    expect(fake.calls).toHaveLength(0);
  });

  it("seçki yoksa null döner", async () => {
    fake.rows("get_selection", []);
    expect(await get_stage_data(SELECTION_ID)).toEqual({ ok: true, data: null });
  });

  it("vitrindeki ürünleri özet, ekip, olgunluk, kapak ve QR bağlantısıyla hazırlar; not taşımaz", async () => {
    const result = await get_stage_data(SELECTION_ID);
    if (!result.ok || !result.data) throw new Error("veri bekleniyordu");
    const { deck, presentation, selection_link, blocked_reason } = result.data;

    expect(deck.map((p) => p.product_id)).not.toContain(HIDDEN);
    expect(deck).toHaveLength(3);
    expect(deck[0]).toEqual({
      product_id: P1,
      name: "Örnek ürün 1",
      summary: "Örnek ürün 1 için tek cümlelik özet.",
      team_name: "Squad 01",
      maturity: "Beta",
      cover_url: expect.stringContaining("cover.webp"),
      link: {
        url: "https://marketplace.divizyon.dev/s/HK2M3N4P",
        display: "marketplace.divizyon.dev/s/HK2M3N4P",
        qr_svg: expect.stringContaining("<svg"),
      },
    });
    expect(deck[1].cover_url).toBeNull();
    expect(JSON.stringify(result.data)).not.toContain("note");
    expect(JSON.stringify(result.data)).not.toContain("Canlı demo için");
    expect(presentation).toMatchObject({
      version: VERSION,
      started_at: presentation_row().started_at,
      state: { phase: "live", current_product_id: P1, is_rehearsal: false },
    });
    expect(selection_link?.url).toBe("https://marketplace.divizyon.dev/s/AB2CD3EF");
    expect(blocked_reason).toBeNull();
    expect(fake.called("public_products")[0].filters).toEqual([
      ["in", "id", PRODUCT_ROWS.map((p) => p.product_id)],
    ]);
  });

  it("sunum kaydı yoksa başlamamış sayılır, sürüm null", async () => {
    fake.rows("selection_presentations", []);
    const result = await get_stage_data(SELECTION_ID);
    expect(result.ok && result.data?.presentation).toMatchObject({
      version: null,
      started_at: null,
      state: { phase: "not_started", current_product_id: null },
    });
  });

  it("taslak seçkide kapanış bağlantısı yok; kapalı seçkide sunum engellenir", async () => {
    fake.rows("get_selection", [selection_row("draft")]);
    const draft = await get_stage_data(SELECTION_ID);
    expect(draft.ok && draft.data?.selection_link).toBeNull();

    fake.rows("get_selection", [selection_row("closed")]);
    const closed = await get_stage_data(SELECTION_ID);
    expect(closed.ok && closed.data?.blocked_reason).toBe(
      "Kapalı ya da arşivdeki seçkiyle sunum başlatılamaz.",
    );
  });

  it("okuma hatası Result hatası döner, fırlatmaz", async () => {
    fake.set("list_selection_products", { data: null, error: { message: "boom" } });
    expect(await get_stage_data(SELECTION_ID)).toMatchObject({ ok: false });
  });
});

describe("get_selection_viewer (AC-4.3.2-05)", () => {
  it("biçimsiz kimlik: bulunamadı, sorgu yok", async () => {
    expect(await get_selection_viewer("biçimsiz")).toEqual({
      ok: true,
      data: { kind: "not_found" },
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("satır yoksa (seçki yok ya da Yayında değil) erişime kapalı", async () => {
    fake.rows("get_selection_viewer", []);
    expect(await get_selection_viewer(SELECTION_ID)).toEqual({
      ok: true,
      data: { kind: "unavailable" },
    });
  });

  it("satırı uygulama tipine çevirir; sürüm ETag biçiminde, not yok", async () => {
    fake.rows("get_selection_viewer", [
      {
        selection_id: SELECTION_ID,
        title: "Demo Day · Aralık",
        event_date: "2026-12-14",
        phase: "closing",
        current_product: null,
        products: [viewer_item(1), viewer_item(2), { bozuk: true }],
        remaining_count: 1,
        version: VERSION,
      },
    ]);
    const result = await get_selection_viewer(SELECTION_ID);
    expect(result).toEqual({
      ok: true,
      data: {
        kind: "found",
        viewer: {
          selection_id: SELECTION_ID,
          title: "Demo Day · Aralık",
          event_date: "2026-12-14",
          phase: "live",
          current_product: null,
          products: [viewer_item(1), viewer_item(2)],
          remaining_count: 1,
          version: `"${VERSION}"`,
        },
      },
    });
    expect(fake.called("get_selection_viewer")[0].args).toEqual({ p_selection_id: SELECTION_ID });
  });

  it("veritabanı hatası Result hatası döner", async () => {
    fake.set("get_selection_viewer", { data: null, error: { message: "boom" } });
    expect(await get_selection_viewer(SELECTION_ID)).toMatchObject({ ok: false });
  });
});

describe("get_return_selection", () => {
  it("yalnızca Yayında seçkiyi (public_selections) döner", async () => {
    fake.rows("public_selections", [{ id: SELECTION_ID, title: "Demo Day" }]);
    expect(await get_return_selection(SELECTION_ID)).toEqual({
      id: SELECTION_ID,
      title: "Demo Day",
    });
    fake.rows("public_selections", []);
    expect(await get_return_selection(SELECTION_ID)).toBeNull();
    expect(await get_return_selection("biçimsiz")).toBeNull();
    expect(fake.called("public_selections")).toHaveLength(2);
  });
});
