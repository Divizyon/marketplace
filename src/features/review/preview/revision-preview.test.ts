import { describe, expect, it } from "vitest";
import type { RevisionValues } from "@/shared/revision/revision-fields";
import { buildRevisionPreview, fieldsNotOnPage, parseRevisionChanges } from "./revision-preview";

// Sentetik veri (repo public).
const published: RevisionValues = {
  images: [],
  name: "Örnek Ürün",
  summary: "Kısa özet",
  description: "Uzun açıklama",
  category: "web",
  platforms: ["web"],
  source: "program",
  partner_id: null,
  sprint_id: null,
  support_email: null,
  video_url: null,
  technologies: ["react"],
  links: [{ link_type: "live_demo", title: "Demo", url: "https://demo.example.com" }],
};

describe("parseRevisionChanges · sprint_id (T-001)", () => {
  it("pozitif tam sayı ya da null alınır; diğer türler atlanır", () => {
    expect(parseRevisionChanges({ sprint_id: 4 }).changes).toEqual({ sprint_id: 4 });
    expect(parseRevisionChanges({ sprint_id: null }).changes).toEqual({ sprint_id: null });
    for (const value of ["4", 0, -1, 4.5]) {
      const parsed = parseRevisionChanges({ sprint_id: value });
      expect(parsed.changes).toEqual({});
      expect(parsed.ignored_keys).toEqual(["sprint_id"]);
    }
  });
});

describe("parseRevisionChanges", () => {
  it("yalnızca REVISION_FIELDS anahtarlarını ve türüne uyan değerleri alır", () => {
    expect(
      parseRevisionChanges({
        summary: "Yeni",
        support_email: null,
        technologies: ["react", "postgres"],
        description: 42, // tür uymuyor
        category: ["web"], // tür uymuyor
        technologies_extra: [],
        links: [{ link_type: "docs", title: "Belge", url: "http://x" }], // https değil
      }),
    ).toEqual({
      changes: { summary: "Yeni", support_email: null, technologies: ["react", "postgres"] },
      ignored_keys: ["description", "category", "technologies_extra", "links"],
    });
  });

  it("nesne olmayan değer: değişiklik yok", () => {
    for (const raw of [null, "x", 1, ["summary"]]) {
      expect(parseRevisionChanges(raw)).toEqual({ changes: {}, ignored_keys: ["changes"] });
    }
  });
});

describe("buildRevisionPreview", () => {
  it("değişiklikleri yayındaki sürüme uygular, vurguyu diffRevision'dan alır", () => {
    const result = buildRevisionPreview(published, {
      video_url: "https://ornek.com/video",
      name: "Örnek Ürün", // aynı değer: değişiklik değil
      technologies: ["react", "postgres"],
    });
    expect(result.edited).toMatchObject({
      name: "Örnek Ürün",
      summary: "Kısa özet",
      video_url: "https://ornek.com/video",
      technologies: ["react", "postgres"],
    });
    // REVISION_FIELDS sırası.
    expect(result.changed_fields).toEqual(["video_url", "technologies"]);
    expect(result.ignored_keys).toEqual([]);
  });

  it("boş değişiklik: içerik aynı, vurgu yok", () => {
    const result = buildRevisionPreview(published, {});
    expect(result.edited).toEqual(published);
    expect(result.changed_fields).toEqual([]);
  });
});

describe("fieldsNotOnPage", () => {
  const page = {
    platform_labels: ["Web"],
    source_label: "Program",
    sprint_name: "Sprint 4",
    partner_name: "Örnek Partner",
    technology_labels: ["React"],
    has_visible_images: true,
  };

  it("etiketi olan alanlar ve çizilebilen görseller sayfada görünür (AC-2.2.1-03)", () => {
    expect(fieldsNotOnPage(page)).toEqual([]);
  });

  it("hiçbir görsel çizilemiyorsa images sayfada görünmez", () => {
    expect(fieldsNotOnPage({ ...page, has_visible_images: false })).toEqual(["images"]);
  });

  it("etiketsiz platform, kaynak, sprint, partner ve teknolojiler de sayfada görünmez", () => {
    expect(
      fieldsNotOnPage({
        platform_labels: [],
        source_label: null,
        sprint_name: null,
        partner_name: null,
        technology_labels: [],
        has_visible_images: false,
      }),
    ).toEqual(["platforms", "source", "sprint_id", "partner_id", "technologies", "images"]);
  });
});
