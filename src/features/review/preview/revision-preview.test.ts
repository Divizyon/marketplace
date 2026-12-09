import { describe, expect, it } from "vitest";
import type { RevisionValues } from "@/shared/revision/revision-fields";
import { buildRevisionPreview, parseRevisionChanges } from "./revision-preview";

// Sentetik veri (repo public).
const published: RevisionValues = {
  images: [],
  name: "Örnek Ürün",
  summary: "Kısa özet",
  description: "Uzun açıklama",
  category: "web",
  platform: "web",
  source: "program",
  partner_id: null,
  support_email: null,
  video_url: null,
  technologies: ["react"],
};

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
        links: [], // sonraki adım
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
