// @vitest-environment node
import { expect, it, vi } from "vitest";

const { follow } = vi.hoisted(() => ({ follow: vi.fn() }));
vi.mock("@/features/selection/short-link", () => ({ follow_selection_product: follow }));

import { GET } from "./route";

it("sayım sonrası 307 ile yönlendirir; önbelleğe alınmaz, indekslenmez", async () => {
  follow.mockResolvedValue("/showcase/ornek-urun-1?selection=s1");
  const res = await GET(new Request("http://localhost/selections/s1/go/p1"), {
    params: Promise.resolve({ id: "s1", product_id: "p1" }),
  });
  expect(follow).toHaveBeenCalledWith("s1", "p1");
  expect(res.status).toBe(307);
  expect(res.headers.get("Location")).toBe("/showcase/ornek-urun-1?selection=s1");
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
});
