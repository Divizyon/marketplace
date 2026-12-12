// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const { is_program_team, stats } = vi.hoisted(() => ({
  is_program_team: vi.fn(),
  stats: vi.fn(),
}));
vi.mock("@/lib/auth/permissions", () => ({
  isProgramTeam: is_program_team,
  PROGRAM_TEAM_REQUIRED: "Bu sayfa yalnızca Program Ekibine açıktır.",
}));
vi.mock("@/features/selection/stats", async (original) => ({
  ...(await original<typeof import("@/features/selection/stats")>()),
  get_access_stats: stats,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { GET } from "./route";

const call = () =>
  GET(new Request("http://localhost/review/selections/s1/stats.csv"), {
    params: Promise.resolve({ id: "s1" }),
  });

beforeEach(() => {
  is_program_team.mockReset().mockResolvedValue(true);
  stats.mockReset();
});

it("Program Ekibine CSV'yi indirme adıyla ve önbelleksiz döner", async () => {
  stats.mockResolvedValue({
    ok: true,
    data: {
      title: "Demo Day",
      rows: [
        {
          product_id: null,
          name: "Seçki sayfası",
          qr: 0,
          short_link: 0,
          selection_page: 3,
          total: 3,
          before_event: 0,
          event_day: 3,
          after_event: 0,
        },
      ],
    },
  });
  const res = await call();
  expect(stats).toHaveBeenCalledWith("s1");
  expect(res.status).toBe(200);
  expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(res.headers.get("Content-Disposition")).toContain(
    "filename=\"demo-day-erisim-istatistikleri.csv\"; filename*=UTF-8''",
  );
  const body = new Uint8Array(await res.arrayBuffer());
  expect([...body.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
});

it("Program Ekibi değilse 403, veri okunmaz", async () => {
  is_program_team.mockResolvedValue(false);
  const res = await call();
  expect(res.status).toBe(403);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(stats).not.toHaveBeenCalled();
});

it("seçki yoksa 404, okuma hatasında 503", async () => {
  stats.mockResolvedValue({ ok: true, data: null });
  expect((await call()).status).toBe(404);
  stats.mockResolvedValue({ ok: false, error: "okunamıyor" });
  expect((await call()).status).toBe(503);
});
