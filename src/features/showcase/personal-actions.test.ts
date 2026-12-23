import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { fail, ok } from "@/shared/result";
import { read_personal_icons } from "./personal-actions";
import { listPublicCoverUrls, withLogoIcons } from "./queries";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("./queries", () => ({ listPublicCoverUrls: vi.fn(), withLogoIcons: vi.fn() }));

const by_slug = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(createClient).mockResolvedValue({
    schema: () => ({ from: () => ({ select: () => ({ in: by_slug }) }) }),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
  by_slug.mockResolvedValue({
    data: [
      { id: "p1", slug: "mirnav" },
      { id: "p2", slug: "kapaksiz" },
    ],
    error: null,
  });
  vi.mocked(listPublicCoverUrls).mockResolvedValue(
    ok(
      new Map([
        ["p1", "https://imzali/kapak.webp"],
        ["p2", null],
      ]),
    ),
  );
  vi.mocked(withLogoIcons).mockImplementation(async (covers) => new Map(covers));
});

describe("read_personal_icons", () => {
  it("görseli olan ürünün adresini slug ile döner, olmayanı atlar", async () => {
    expect(await read_personal_icons(["mirnav", "kapaksiz"])).toEqual({
      mirnav: "https://imzali/kapak.webp",
    });
  });

  it("geçersiz girdide veritabanına gitmez", async () => {
    expect(await read_personal_icons("mirnav")).toEqual({});
    expect(await read_personal_icons([1, "../x", null])).toEqual({});
    expect(by_slug).not.toHaveBeenCalled();
  });

  it("kapaklar okunamazsa logo yine denenir", async () => {
    vi.mocked(listPublicCoverUrls).mockResolvedValue(fail("hata"));
    vi.mocked(withLogoIcons).mockResolvedValue(new Map([["p1", "https://imzali/logo.webp"]]));
    expect(await read_personal_icons(["mirnav"])).toEqual({ mirnav: "https://imzali/logo.webp" });
  });

  it("ürünler okunamazsa boş döner", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    by_slug.mockResolvedValue({ data: null, error: { message: "hata" } });
    expect(await read_personal_icons(["mirnav"])).toEqual({});
  });
});
