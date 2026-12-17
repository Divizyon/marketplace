import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select }));
const schema = vi.fn(() => ({ from }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ schema })),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

import {
  buildProfileShortUrl,
  resolveProfileShortCode,
} from "./short-link";
import {
  parseProfileCardSize,
  profileCardPath,
  profileShortLinkPath,
} from "./paths";

const USER_ID = "11111111-1111-4111-8111-111111111111";

describe("share-kit/paths", () => {
  it("normalizes short link paths and builds card paths", () => {
    expect(profileShortLinkPath(" abcd2345 ")).toBe("/p/ABCD2345");
    expect(profileCardPath(USER_ID.toUpperCase(), "square")).toBe(
      `/participants/${USER_ID}/card?size=square`,
    );
    expect(profileCardPath(USER_ID, "landscape")).toBe(
      `/participants/${USER_ID}/card?size=landscape`,
    );
  });

  it("parses card size with landscape default and rejects invalid values", () => {
    expect(parseProfileCardSize(null)).toBe("landscape");
    expect(parseProfileCardSize("")).toBe("landscape");
    expect(parseProfileCardSize("square")).toBe("square");
    expect(parseProfileCardSize("landscape")).toBe("landscape");
    expect(parseProfileCardSize("portrait")).toBeNull();
  });
});

describe("resolveProfileShortCode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null without hitting DB for malformed codes", async () => {
    const result = await resolveProfileShortCode("invalid-code!");
    expect(result).toEqual({ ok: true, data: null });
    expect(schema).not.toHaveBeenCalled();
  });

  it("normalizes lowercase/whitespace codes and returns user_id for open profiles", async () => {
    maybeSingle.mockResolvedValueOnce({ data: { user_id: USER_ID }, error: null });

    const result = await resolveProfileShortCode(" abcd2345 ");
    expect(result).toEqual({ ok: true, data: USER_ID });
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(from).toHaveBeenCalledWith("public_profiles");
    expect(select).toHaveBeenCalledWith("user_id");
    expect(eq).toHaveBeenCalledWith("short_code", "ABCD2345");
  });

  it("returns null when profile is closed or missing", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const result = await resolveProfileShortCode("ABCD2345");
    expect(result).toEqual({ ok: true, data: null });
  });

  it("returns fail on DB error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    maybeSingle.mockResolvedValueOnce({ data: null, error: { code: "500", message: "boom" } });

    const result = await resolveProfileShortCode("ABCD2345");
    expect(result.ok).toBe(false);
    errorSpy.mockRestore();
  });

  it("builds full short URL cleanly", () => {
    expect(buildProfileShortUrl("https://marketplace.divizyon.dev/", "abcd2345")).toBe(
      "https://marketplace.divizyon.dev/p/ABCD2345",
    );
  });
});
