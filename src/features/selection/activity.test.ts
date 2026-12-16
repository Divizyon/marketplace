// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "./__fixtures__/db";
import { SELECTION_ID } from "./__fixtures__/selection";

const { db, requireProgramTeam } = vi.hoisted(() => ({
  db: { current: null as unknown },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));

import { get_selection_activity, SELECTION_ACTIVITY_LIMIT } from "./activity";

const fake = fake_db();
// Sentetik kişiler (repo public).
const ACTOR_A = "a0000000-0000-4000-8000-000000000001";
const ACTOR_B = "a0000000-0000-4000-8000-000000000002";

const log = (id: number, action: string, actor_id: string) => ({
  id,
  action,
  actor_id,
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
      log(3, "closed", ACTOR_B),
      log(2, "published", ACTOR_A),
      log(1, "created", ACTOR_A),
    ]);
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
            actor_name: "Örnek Üye",
            created_at: "2026-12-14T13:00:00+00:00",
          },
          {
            id: 2,
            action: "published",
            action_label: "Yayınlandı",
            actor_name: "Deneme Kişi",
            created_at: "2026-12-14T12:00:00+00:00",
          },
          {
            id: 1,
            action: "created",
            action_label: "Oluşturuldu",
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
