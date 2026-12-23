import { afterEach, expect, it, vi } from "vitest";
import { load_login_products } from "./login_products";
import { listPublishedProducts, listPublicCoverUrls } from "../queries";

vi.mock("server-only", () => ({}));
vi.mock("../queries", () => ({
  listPublishedProducts: vi.fn(),
  listPublicCoverUrls: vi.fn(),
  listShowcaseCategories: async () => ({ ok: true, data: [{ value: "art", label: "Sanat" }] }),
}));
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

it("yalnız imzalı ikonları ve kart alanlarını döndürür", async () => {
  const item = {
    id: "1",
    name: "Ada",
    category: "art",
    maturity: "demo" as const,
    slug: "ada",
    summary: "gizli",
  };
  vi.mocked(listPublishedProducts).mockResolvedValue({
    ok: true,
    data: { products: [item, { ...item, id: "2" }], hasNextPage: false },
  });
  vi.mocked(listPublicCoverUrls).mockResolvedValue({ ok: true, data: new Map([["1", "/icon"]]) });
  expect(await load_login_products()).toEqual([
    { id: "1", name: "Ada", category: "Sanat", maturity: "Demo", url: "/icon" },
  ]);
  expect(listPublicCoverUrls).toHaveBeenCalledWith(["1", "2"]);
});
it("hata veya gecikmede arka planı boş bırakır", async () => {
  vi.useFakeTimers();
  vi.mocked(listPublishedProducts)
    .mockRejectedValueOnce(new Error())
    .mockReturnValueOnce(new Promise(() => {}));
  expect(await load_login_products()).toEqual([]);
  const pending = load_login_products();
  await vi.advanceTimersByTimeAsync(3000);
  expect(await pending).toEqual([]);
  expect(listPublicCoverUrls).not.toHaveBeenCalled();
});
