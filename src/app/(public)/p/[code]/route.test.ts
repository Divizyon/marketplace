import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveProfileShortCode = vi.fn();

vi.mock("@/features/participant-profile/share-kit/short-link", () => ({
  resolveProfileShortCode: (...args: unknown[]) => resolveProfileShortCode(...args),
}));

import { GET } from "./route";

const USER_ID = "11111111-1111-4111-8111-111111111111";

describe("GET /p/[code]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects with 307 and no-store when profile is open", async () => {
    resolveProfileShortCode.mockResolvedValueOnce({ ok: true, data: USER_ID });

    const response = await GET(new Request("https://marketplace.divizyon.dev/p/ABCD2345"), {
      params: Promise.resolve({ code: "ABCD2345" }),
    });

    expect(response.status).toBe(307);
    expect(response.headers.get("Location")).toBe(`/participants/${USER_ID}`);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("returns 404 with no-store when profile is closed or code is unknown", async () => {
    resolveProfileShortCode.mockResolvedValueOnce({ ok: true, data: null });

    const response = await GET(new Request("https://marketplace.divizyon.dev/p/ABCD2345"), {
      params: Promise.resolve({ code: "ABCD2345" }),
    });

    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("returns 503 on database error", async () => {
    resolveProfileShortCode.mockResolvedValueOnce({ ok: false, error: "hata" });

    const response = await GET(new Request("https://marketplace.divizyon.dev/p/ABCD2345"), {
      params: Promise.resolve({ code: "ABCD2345" }),
    });

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
