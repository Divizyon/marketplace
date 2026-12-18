// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const { is_program_team, get_collection, get_collection_stats } = vi.hoisted(() => ({
  is_program_team: vi.fn(),
  get_collection: vi.fn(),
  get_collection_stats: vi.fn(),
}));
vi.mock("@/lib/auth/permissions", () => ({
  isProgramTeam: is_program_team,
  PROGRAM_TEAM_REQUIRED: "Bu sayfa yalnızca Program Ekibine açıktır.",
}));
vi.mock("@/features/collection/queries", () => ({ get_collection }));
vi.mock("@/features/collection/stats-queries", () => ({ get_collection_stats }));

import { GET } from "./route";

const call = (query = "?range=30") =>
  GET(new Request(`http://localhost/review/collections/c1/stats.csv${query}`), {
    params: Promise.resolve({ id: "c1" }),
  });

beforeEach(() => {
  is_program_team.mockReset().mockResolvedValue(true);
  get_collection
    .mockReset()
    .mockResolvedValue({ ok: true, data: { slug: "saglik", title: "Sağlık" } });
  get_collection_stats
    .mockReset()
    .mockResolvedValue({ ok: true, data: { page: 3, qr: 0, embed: 0, products: [] } });
});

it("Program Ekibine seçili aralığın CSV'sini indirme adıyla ve önbelleksiz döner", async () => {
  const res = await call();
  expect(get_collection_stats).toHaveBeenCalledWith("c1", expect.objectContaining({ days: 30 }));
  expect(res.status).toBe(200);
  expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(res.headers.get("Content-Disposition")).toContain('filename="saglik-istatistik-30.csv"');
  expect(await res.text()).toContain('"30 gün","Sayfa ziyareti","",3');
});

it("Program Ekibi değilse 403, veri okunmaz", async () => {
  is_program_team.mockResolvedValue(false);
  expect((await call()).status).toBe(403);
  expect(get_collection).not.toHaveBeenCalled();
  expect(get_collection_stats).not.toHaveBeenCalled();
});

it("koleksiyon yoksa 404, okuma hatasında 503", async () => {
  get_collection_stats.mockResolvedValue({ ok: true, data: null });
  expect((await call()).status).toBe(404);
  get_collection_stats.mockResolvedValue({ ok: false, error: "okunamıyor" });
  expect((await call()).status).toBe(503);
});
