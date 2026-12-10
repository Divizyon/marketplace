import { describe, expect, it } from "vitest";
import type { RevisionLink } from "@/shared/revision/revision-fields";
import {
  checkedRevisionLinks,
  currentRevisionLinks,
  currentRevisionVideo,
  toRevisionLinkViews,
  withRevisionLinks,
} from "./revision-links";

// Sentetik veri (repo public).
const demo: RevisionLink = { link_type: "live_demo", title: "Demo", url: "https://demo.ornek.com" };
const code: RevisionLink = {
  link_type: "source_code",
  title: "Kod",
  url: "https://git.ornek.com/u",
};
const play: RevisionLink = {
  link_type: "play_store",
  title: "Play",
  url: "https://play.google.com/store/apps/details?id=x",
};
const VIDEO = "https://youtu.be/abc";
const PUBLISHED = { links: [demo, code], video_url: VIDEO };

describe("currentRevisionLinks / currentRevisionVideo", () => {
  it("taslakta öneri yoksa yayındaki değerler", () => {
    expect(currentRevisionLinks([code, demo], { name: "x" })).toEqual([demo, code]);
    expect(currentRevisionVideo(VIDEO, null)).toBe(VIDEO);
  });

  it("taslaktaki öneri yayındakinin yerine geçer; video null 'kaldırıldı'dır", () => {
    expect(currentRevisionLinks([demo], { links: [play] })).toEqual([play]);
    expect(currentRevisionVideo(VIDEO, { video_url: null })).toBeNull();
  });
});

describe("withRevisionLinks", () => {
  it("diğer anahtarları korur, değişen links ve video_url'i yazar", () => {
    const result = withRevisionLinks({ name: "Yeni Ad" }, PUBLISHED, {
      links: [demo, play],
      video_url: null,
    });
    expect(result.changes).toEqual({ name: "Yeni Ad", video_url: null, links: [demo, play] });
    expect(result.changed_fields).toEqual(["name", "video_url", "links"]);
  });

  it("yayındakiyle aynıysa anahtarları çıkarır (geri alma)", () => {
    const result = withRevisionLinks(
      { links: [play], video_url: null, summary: "Özet" },
      PUBLISHED,
      { links: [code, { ...demo, title: " Demo " }], video_url: VIDEO },
    );
    expect(result.changes).toEqual({ summary: "Özet" });
    expect(result.changed_fields).toEqual(["summary"]);
  });
});

describe("toRevisionLinkViews", () => {
  it("aynı tür ve adreste yayındaki kontrol sonucu, değişen adreste sonuç yok", () => {
    const views = toRevisionLinkViews(
      [demo, { ...code, url: "https://git.ornek.com/yeni" }],
      [
        { ...demo, check_status: "ok", checked_at: "2026-12-01T10:00:00Z" },
        { ...code, check_status: "failed", checked_at: "2026-12-01T10:00:00Z" },
      ],
    );
    expect(views.map((v) => [v.link_type, v.check_status, v.checked_at])).toEqual([
      ["live_demo", "ok", "2026-12-01T10:00:00Z"],
      ["source_code", null, null],
    ]);
  });
});

describe("checkedRevisionLinks", () => {
  it("yalnızca Canlı Demo, App Store ve Play Store", () => {
    expect(checkedRevisionLinks([demo, code, play])).toEqual([demo, play]);
  });
});
