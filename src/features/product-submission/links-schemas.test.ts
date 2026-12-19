import { describe, expect, it } from "vitest";
import {
  checkHttpsUrl,
  hasWorkingPrimaryLink,
  LINK_MESSAGES,
  LINK_TITLE_LIMITS,
  parseProductLinks,
  parseVideoUrl,
  toLinkCheckStatus,
} from "./links-schemas";
import { LINK_TYPES } from "./links-types";

function form(values: Record<string, string>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => fd.set(k, v));
  return fd;
}

const ALL = LINK_TYPES;

describe("checkHttpsUrl (AC-1.2.2-02)", () => {
  it("https adresi kabul eder ve kırpar", () => {
    expect(checkHttpsUrl("  https://demo.example.com/app  ")).toEqual({
      ok: true,
      url: "https://demo.example.com/app",
    });
  });

  it.each([
    ["", LINK_MESSAGES.urlRequired],
    ["http://demo.example.com", LINK_MESSAGES.urlNotHttps],
    ["ftp://demo.example.com", LINK_MESSAGES.urlNotHttps],
    ["javascript:alert(1)", LINK_MESSAGES.urlNotHttps],
    ["demo.example.com", LINK_MESSAGES.urlInvalid],
    ["https://", LINK_MESSAGES.urlInvalid],
    ["https://intranet", LINK_MESSAGES.urlInvalid],
    ["https://kullanici:parola@demo.example.com", LINK_MESSAGES.urlInvalid],
    [`https://example.com/${"a".repeat(2100)}`, LINK_MESSAGES.urlTooLong],
  ])("%s → hata", (input, error) => {
    expect(checkHttpsUrl(input)).toEqual({ ok: false, error });
  });
});

describe("parseVideoUrl (AC-1.2.2-04)", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["https://youtube.com/watch?v=dQw4w9WgXcQ&t=10", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    [
      "https://www.loom.com/share/0123456789abcdef0123456789abcdef",
      "https://www.loom.com/share/0123456789abcdef0123456789abcdef",
    ],
    [
      "https://loom.com/embed/0123456789abcdef0123456789abcdef",
      "https://www.loom.com/share/0123456789abcdef0123456789abcdef",
    ],
    ["https://player.vimeo.com/video/123456", "https://vimeo.com/123456"],
  ])("%s → normalize edilir", (input, url) => {
    expect(parseVideoUrl(input)?.url).toBe(url);
  });

  it.each([
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=kisa",
    "https://www.youtube.com/channel/UC123",
    "https://youtube.com.kotu.example/watch?v=dQw4w9WgXcQ",
    "https://www.dailymotion.com/video/x7tgad0",
    "https://www.loom.com/looms/videos",
    "https://example.com/video.mp4",
  ])("%s → reddedilir", (input) => {
    expect(parseVideoUrl(input)).toBeNull();
  });
});

describe("parseProductLinks (AC-1.2.2-01, 02, 04)", () => {
  it("dolu satırları bağlantıya çevirir, boş satırları atlar (silme)", () => {
    const result = parseProductLinks(
      form({
        "link.live_demo.title": " Canlı demo ",
        "link.live_demo.url": "https://demo.example.com",
        "link.docs.title": "",
        "link.docs.url": "",
        video_url: "https://youtu.be/dQw4w9WgXcQ",
      }),
      ALL,
    );
    expect(result).toEqual({
      ok: true,
      data: {
        links: [{ link_type: "live_demo", title: "Canlı demo", url: "https://demo.example.com" }],
        video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      },
    });
  });

  it("her türden en fazla 1: aynı alanın ikinci değeri dikkate alınmaz", () => {
    const fd = form({});
    fd.append("link.app_store.title", "Birinci");
    fd.append("link.app_store.title", "İkinci");
    fd.append("link.app_store.url", "https://apps.apple.com/app/id1");
    fd.append("link.app_store.url", "https://apps.apple.com/app/id2");
    const result = parseProductLinks(fd, ALL);
    expect(result.ok && result.data.links).toEqual([
      { link_type: "app_store", title: "Birinci", url: "https://apps.apple.com/app/id1" },
    ]);
  });

  it("başlık ya da adres eksikse ikisi de zorunlu", () => {
    const result = parseProductLinks(
      form({ "link.play_store.url": "https://play.google.com/store/apps/details?id=x" }),
      ALL,
    );
    expect(result).toEqual({
      ok: false,
      fieldErrors: { "link.play_store.title": LINK_MESSAGES.titleRequired },
    });
    expect(parseProductLinks(form({ "link.docs.title": "Belgeler" }), ALL)).toEqual({
      ok: false,
      fieldErrors: { "link.docs.url": LINK_MESSAGES.urlRequired },
    });
  });

  it("HTTPS olmayan adreste kayıt engellenir", () => {
    const result = parseProductLinks(
      form({ "link.source_code.title": "Kod", "link.source_code.url": "http://git.example.com" }),
      ALL,
    );
    expect(result).toEqual({
      ok: false,
      fieldErrors: { "link.source_code.url": LINK_MESSAGES.urlNotHttps },
    });
  });

  it("başlık üst sınırı", () => {
    const result = parseProductLinks(
      form({
        "link.docs.title": "a".repeat(LINK_TITLE_LIMITS.max + 1),
        "link.docs.url": "https://docs.example.com",
      }),
      ALL,
    );
    expect(result).toEqual({
      ok: false,
      fieldErrors: { "link.docs.title": LINK_MESSAGES.titleTooLong },
    });
  });

  it("link_types tablosunda olmayan tür kaydedilmez", () => {
    const result = parseProductLinks(
      form({ "link.docs.title": "Belgeler", "link.docs.url": "https://docs.example.com" }),
      ["live_demo"],
    );
    expect(result).toEqual({
      ok: false,
      fieldErrors: { "link.docs.url": LINK_MESSAGES.typeInvalid },
    });
  });

  it("geçersiz video", () => {
    expect(
      parseProductLinks(form({ video_url: "https://www.dailymotion.com/video/x7tgad0" }), ALL),
    ).toEqual({
      ok: false,
      fieldErrors: { video_url: LINK_MESSAGES.videoInvalid },
    });
  });

  it("boş form: bağlantı ve video yok", () => {
    expect(parseProductLinks(form({}), ALL)).toEqual({
      ok: true,
      data: { links: [], video_url: null },
    });
  });
});

describe("hasWorkingPrimaryLink (AC-1.2.2-01)", () => {
  it("çalışan demo ya da mağaza bağlantısı gerekir", () => {
    expect(hasWorkingPrimaryLink([{ link_type: "play_store", check_status: "ok" }])).toBe(true);
    expect(
      hasWorkingPrimaryLink([
        { link_type: "live_demo", check_status: "failed" },
        { link_type: "app_store", check_status: null },
      ]),
    ).toBe(false);
    // Kaynak kod ve dokümantasyon sayılmaz.
    expect(hasWorkingPrimaryLink([{ link_type: "source_code", check_status: "ok" }])).toBe(false);
    expect(hasWorkingPrimaryLink([])).toBe(false);
  });
});

describe("toLinkCheckStatus", () => {
  it("yalnızca ok ve failed; diğerleri kontrol edilmedi", () => {
    expect(toLinkCheckStatus("ok")).toBe("ok");
    expect(toLinkCheckStatus("failed")).toBe("failed");
    expect(toLinkCheckStatus(null)).toBeNull();
    expect(toLinkCheckStatus("pending")).toBeNull();
  });
});
