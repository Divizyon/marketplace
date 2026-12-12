// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireProgramTeam } = vi.hoisted(() => ({ requireProgramTeam: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));

import { save_presentation_state } from "./presentation-actions";
import { synthetic } from "./synthetic";

const PUBLISHED = "5e1ec710-0000-4000-8000-000000000001";
const DRAFT = "5e1ec710-0000-4000-8000-000000000002";
const CLOSED = "5e1ec710-0000-4000-8000-000000000003";
const EMPTY = "5e1ec710-0000-4000-8000-000000000005";
const P1 = "9a0d0c70-0000-4000-8000-000000000001";
const P2 = "9a0d0c70-0000-4000-8000-000000000002";
const HIDDEN = "9a0d0c70-0000-4000-8000-000000000004";

beforeEach(() => {
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
  for (const id of [PUBLISHED, DRAFT]) {
    synthetic.save_presentation({
      ...synthetic.presentation(id),
      phase: "not_started",
      presented_product_ids: [],
    });
  }
});

describe("save_presentation_state", () => {
  it("yetki kontrolünü önce yapar; Program Ekibi değilse yazmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Bu sayfa yalnızca Program Ekibine açıktır."));
    await expect(
      save_presentation_state(PUBLISHED, { phase: "opening", current_product_id: null }),
    ).rejects.toThrow();
    expect(synthetic.presentation(PUBLISHED).phase).toBe("not_started");
  });

  it("geçişi yazar, sunulanları sunucuda biriktirir", async () => {
    await save_presentation_state(PUBLISHED, { phase: "opening", current_product_id: null });
    await save_presentation_state(PUBLISHED, { phase: "live", current_product_id: P1 });
    await save_presentation_state(PUBLISHED, { phase: "live", current_product_id: P2 });
    expect(synthetic.presentation(PUBLISHED)).toMatchObject({
      phase: "live",
      current_product_id: P2,
      presented_product_ids: [P1, P2],
      is_rehearsal: false,
    });
  });

  it("taslak seçkide prova işaretini sunucu koyar", async () => {
    await save_presentation_state(DRAFT, { phase: "opening", current_product_id: null });
    expect(synthetic.presentation(DRAFT).is_rehearsal).toBe(true);
  });

  it("bitirince ended olur; yeniden başlatınca sunulanlar sıfırlanır", async () => {
    await save_presentation_state(PUBLISHED, { phase: "live", current_product_id: P1 });
    await save_presentation_state(PUBLISHED, { phase: "ended", current_product_id: null });
    expect(synthetic.presentation(PUBLISHED)).toMatchObject({
      phase: "ended",
      presented_product_ids: [P1],
    });
    await save_presentation_state(PUBLISHED, { phase: "opening", current_product_id: null });
    expect(synthetic.presentation(PUBLISHED).presented_product_ids).toEqual([]);
  });

  it.each([
    ["sunuma dahil olmayan ürün", PUBLISHED, { phase: "live", current_product_id: HIDDEN }],
    ["live aşamasında ürünsüz", PUBLISHED, { phase: "live", current_product_id: null }],
    ["kapanışta ürünle", PUBLISHED, { phase: "closing", current_product_id: P1 }],
    ["bilinmeyen aşama", PUBLISHED, { phase: "not_started", current_product_id: null }],
    ["biçimsiz girdi", PUBLISHED, "live"],
    ["kapalı seçki", CLOSED, { phase: "opening", current_product_id: null }],
    ["ürünsüz seçki", EMPTY, { phase: "opening", current_product_id: null }],
    ["bilinmeyen seçki", "yok", { phase: "opening", current_product_id: null }],
  ])("%s reddedilir", async (_, id, update) => {
    const before = synthetic.presentation(id);
    expect(await save_presentation_state(id, update)).toEqual({ ok: false });
    expect(synthetic.presentation(id)).toEqual(before);
  });
});
