// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Json } from "@/lib/database.types";
import { fake_db } from "./__fixtures__/db";
import { SELECTION_ID } from "./__fixtures__/selection";

const { db, requireProgramTeam } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));

import { activity_detail, get_selection_activity, SELECTION_ACTIVITY_LIMIT } from "./activity";

const fake = fake_db();
// Sentetik kişiler (repo public).
const ACTOR_A = "a0000000-0000-4000-8000-000000000001";
const ACTOR_B = "a0000000-0000-4000-8000-000000000002";

const PRODUCT = "9a0d0c70-0000-4000-8000-000000000001";

const log = (id: number, action: string, actor_id: string, details: unknown = null) => ({
  id,
  action,
  actor_id,
  details,
  created_at: `2026-12-14T1${id}:00:00+00:00`,
});

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("get_selection_activity (T-068 · AC-4.1.5-05)", () => {
  it("yetkisizse okumaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("yetki"));
    await expect(get_selection_activity(SELECTION_ID)).rejects.toThrow();
    expect(fake.calls).toHaveLength(0);
  });

  it("işlem, kişi adı ve tarihi en yeni üstte döner; e-posta okunmaz", async () => {
    fake.rows("selection_activity_log", [
      log(3, "closed", ACTOR_B, { from: "published", to: "closed" }),
      log(2, "product_added", ACTOR_A, { product_id: PRODUCT }),
      log(1, "created", ACTOR_A, { to: "draft" }),
    ]);
    fake.rows("products", [{ id: PRODUCT, name: "Ankara Atlası" }]);
    fake.rows("users", [
      { id: ACTOR_A, name: "Deneme", surname: "Kişi" },
      { id: ACTOR_B, name: "Örnek", surname: "Üye" },
    ]);

    const result = await get_selection_activity(SELECTION_ID);
    expect(result).toEqual({
      ok: true,
      data: {
        truncated: false,
        entries: [
          {
            id: 3,
            action: "closed",
            action_label: "Kapatıldı",
            detail: "Yayında → Kapalı",
            actor_name: "Örnek Üye",
            created_at: "2026-12-14T13:00:00+00:00",
          },
          {
            id: 2,
            action: "product_added",
            action_label: "Ürün eklendi",
            detail: "Ankara Atlası",
            actor_name: "Deneme Kişi",
            created_at: "2026-12-14T12:00:00+00:00",
          },
          {
            id: 1,
            action: "created",
            action_label: "Oluşturuldu",
            detail: "Taslak",
            actor_name: "Deneme Kişi",
            created_at: "2026-12-14T11:00:00+00:00",
          },
        ],
      },
    });

    const [query] = fake.called("selection_activity_log");
    expect(query.filters).toEqual([
      ["eq", "selection_id", SELECTION_ID],
      ["order", "id", { ascending: false }],
      ["limit", SELECTION_ACTIVITY_LIMIT],
    ]);
    const [users] = fake.called("users");
    expect(users.select).toBe("id, name, surname");
    expect(users.filters).toEqual([["in", "id", [ACTOR_B, ACTOR_A]]]);
    const [products] = fake.called("products");
    expect(products.select).toBe("id, name");
    expect(products.filters).toEqual([["in", "id", [PRODUCT]]]);
  });

  it("ürün adı okunamazsa kayıt yine döner, ayrıntı boş kalır", async () => {
    fake.rows("selection_activity_log", [
      log(1, "product_removed", ACTOR_A, { product_id: PRODUCT }),
    ]);
    fake.set("products", { data: null, error: { message: "izin yok" } });
    const result = await get_selection_activity(SELECTION_ID);
    expect(result.ok && result.data.entries[0]).toMatchObject({ detail: null });
  });

  it("kişi adları okunamazsa geçmiş yine döner, ad boş kalır", async () => {
    fake.rows("selection_activity_log", [log(1, "published", ACTOR_A)]);
    fake.set("users", { data: null, error: { message: "izin yok" } });
    const result = await get_selection_activity(SELECTION_ID);
    expect(result.ok && result.data.entries[0]).toMatchObject({ actor_name: null });
  });

  it("geçmiş okunamazsa genel hata döner", async () => {
    fake.set("selection_activity_log", {
      data: null,
      error: { code: "42501", message: "izin yok" },
    });
    const result = await get_selection_activity(SELECTION_ID);
    expect(result.ok).toBe(false);
  });

  it("biçimsiz kimlikte okumadan boş döner; sınıra ulaşınca kesildiği bildirilir", async () => {
    expect(await get_selection_activity("yok")).toEqual({
      ok: true,
      data: { entries: [], truncated: false },
    });
    expect(fake.calls).toHaveLength(0);

    fake.rows(
      "selection_activity_log",
      Array.from({ length: SELECTION_ACTIVITY_LIMIT }, (_, i) => log(i, "updated", ACTOR_A)),
    );
    const result = await get_selection_activity(SELECTION_ID);
    expect(result.ok && result.data.truncated).toBe(true);
  });
});

describe("activity_detail (Yankı ve Onur kararı, 17 Ara)", () => {
  const names = new Map([[PRODUCT, "Ankara Atlası"]]);
  it.each([
    ["published", { from: "draft", to: "published" }, "Taslak → Yayında"],
    ["archived", { from: "closed", to: "archived" }, "Kapalı → Arşiv"],
    ["unarchived", { from: "archived", to: "draft" }, "Arşiv → Taslak"],
    ["created", { to: "draft" }, "Taslak"],
    [
      "copied",
      { to: "draft", copied_count: 3, skipped_count: 1 },
      "Taslak · 3 ürün kopyalandı · 1 ürün alınmadı",
    ],
    ["updated", { fields: ["title", "event_date"] }, "Değişen: Başlık, Etkinlik tarihi"],
    ["note_changed", { product_id: PRODUCT }, "Ankara Atlası"],
    ["presentation_state_changed", { phase: "product", product_id: PRODUCT }, "Ankara Atlası"],
    ["presentation_started", { rehearsal: true }, "Prova"],
    ["presentation_ended", { reason: "selection_closed" }, "Seçki kapatıldığı için"],
    ["products_reordered", null, null],
    ["presentation_ended", { reason: "manual" }, null],
  ] satisfies [string, Json, string | null][])("%s %j → %s", (action, details, expected) => {
    expect(activity_detail(action, details, names)).toBe(expected);
  });
});
