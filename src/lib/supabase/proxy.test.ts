// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUserMock = vi.fn();
const createServerClientMock = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => createServerClientMock(...args),
}));

vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
  },
}));

import { updateSession } from "./proxy";

const request = (url: string, cookie?: string) =>
  new NextRequest(new URL(url, "http://localhost"), {
    headers: cookie ? { cookie } : undefined,
  });

describe("updateSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createServerClientMock.mockReturnValue({
      auth: { getUser: getUserMock },
    });
  });

  it("çerezsiz herkese açık yolda Supabase istemcisi oluşturmadan devam eder", async () => {
    for (const path of ["/", "/showcase/demo"]) {
      const res = await updateSession(request(path));
      expect(res.headers.get("location")).toBeNull();
      expect(res.status).toBe(200);
    }

    expect(createServerClientMock).not.toHaveBeenCalled();
    expect(getUserMock).not.toHaveBeenCalled();
  });

  it("çerezsiz korumalı yolda Supabase istemcisi oluşturmadan /login'e yönlendirir", async () => {
    for (const path of ["/products", "/review"]) {
      const res = await updateSession(request(path));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        `http://localhost/login?next=${encodeURIComponent(path)}`,
      );
    }

    expect(createServerClientMock).not.toHaveBeenCalled();
    expect(getUserMock).not.toHaveBeenCalled();
  });

  it("sb-* çerezi olan herkese açık yolda getUser çağırır ve setAll çerezlerini korur", async () => {
    createServerClientMock.mockImplementationOnce(
      (
        _url: string,
        _key: string,
        options: {
          cookies: {
            getAll: () => unknown;
            setAll: (
              cookiesToSet: Array<{
                name: string;
                value: string;
                options?: Record<string, unknown>;
              }>,
              headers: Record<string, string>,
            ) => void;
          };
        },
      ) => ({
        auth: {
          getUser: async () => {
            getUserMock();
            options.cookies.setAll(
              [{ name: "sb-test-auth-token", value: "refreshed", options: { path: "/" } }],
              { "x-auth-refreshed": "1" },
            );
            return { data: { user: { id: "user-1" } } };
          },
        },
      }),
    );

    const res = await updateSession(request("/showcase/demo", "sb-test-auth-token=old"));

    expect(createServerClientMock).toHaveBeenCalledTimes(1);
    expect(getUserMock).toHaveBeenCalledTimes(1);
    expect(res.headers.get("location")).toBeNull();
    expect(res.cookies.get("sb-test-auth-token")?.value).toBe("refreshed");
    expect(res.headers.get("x-auth-refreshed")).toBe("1");
  });

  it("sb-* çerezi olan korumalı yolda user null dönerse /login'e yönlendirir", async () => {
    getUserMock.mockResolvedValueOnce({ data: { user: null } });

    const res = await updateSession(request("/products", "sb-test-auth-token=expired"));

    expect(createServerClientMock).toHaveBeenCalledTimes(1);
    expect(getUserMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/login?next=%2Fproducts");
  });
});
