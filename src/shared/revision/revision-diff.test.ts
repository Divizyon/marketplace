import { describe, expect, it } from "vitest";
import { diffRevision } from "./revision-diff";
import { REVISION_FIELDS, type RevisionValues } from "./revision-fields";

const PUBLISHED: RevisionValues = {
  name: "Kampüs Rehberi",
  summary: "Kampüste yolunu bulmak için etkileşimli harita uygulaması.",
  description: "Uzun açıklama.\nİkinci satır.",
  category: "education",
  platform: "web",
  source: "program",
  partner_id: "00000000-0000-4000-8000-000000000001",
  support_email: "ekip@ornek.com",
  video_url: "https://ornek.com/video",
  technologies: ["react", "postgres"],
};

describe("diffRevision", () => {
  it("aynı değerlerde değişiklik yok", () => {
    expect(diffRevision(PUBLISHED, { ...PUBLISHED })).toEqual({ changes: {}, changed_fields: [] });
  });

  it("yalnızca değişen anahtarları, düzenlenmiş değerle döner", () => {
    const diff = diffRevision(PUBLISHED, { ...PUBLISHED, summary: "Yeni özet metni burada." });
    expect(diff.changes).toEqual({ summary: "Yeni özet metni burada." });
    expect(diff.changed_fields).toEqual(["summary"]);
    expect("name" in diff.changes).toBe(false);
  });

  it("changed_fields REVISION_FIELDS sırasındadır", () => {
    const diff = diffRevision(PUBLISHED, {
      ...PUBLISHED,
      technologies: ["react"],
      name: "Yeni Ad",
      category: "health",
    });
    expect(diff.changed_fields).toEqual(["name", "category", "technologies"]);
    const order = diff.changed_fields.map((f) => REVISION_FIELDS.indexOf(f));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("baş/son boşluk, CRLF ve NFC farkı değişiklik sayılmaz", () => {
    const edited: RevisionValues = {
      ...PUBLISHED,
      name: "  Kampüs Rehberi\t",
      description: "Uzun açıklama.\r\nİkinci satır.  ",
      // "ü" ayrık biçimde (u + birleşik iki nokta)
      summary: PUBLISHED.summary!.normalize("NFD"),
    };
    expect(diffRevision(PUBLISHED, edited).changed_fields).toEqual([]);
  });

  it("değişen metin kaydedilen biçimde (kırpılmış, NFC) yazılır", () => {
    const diff = diffRevision(PUBLISHED, { ...PUBLISHED, name: "  Yeni Ad̈ " });
    expect(diff.changes.name).toBe("Yeni Ad̈".normalize("NFC"));
  });

  it("boş ya da yalnızca boşluk metin null sayılır", () => {
    const empty = { ...PUBLISHED, video_url: null, support_email: null };
    expect(
      diffRevision(empty, { ...empty, video_url: "   ", support_email: "" }).changed_fields,
    ).toEqual([]);

    const cleared = diffRevision(PUBLISHED, { ...PUBLISHED, video_url: "  " });
    expect(cleared.changes).toEqual({ video_url: null });
  });

  it("partner_id null ↔ uuid değişikliği yakalanır", () => {
    expect(diffRevision(PUBLISHED, { ...PUBLISHED, partner_id: null }).changes).toEqual({
      partner_id: null,
    });
    const none = { ...PUBLISHED, partner_id: null };
    expect(diffRevision(none, PUBLISHED).changes).toEqual({ partner_id: PUBLISHED.partner_id });
  });

  it("teknoloji etiketleri sırasız ve tekrarsız karşılaştırılır", () => {
    expect(
      diffRevision(PUBLISHED, { ...PUBLISHED, technologies: ["postgres", " react", "react"] })
        .changed_fields,
    ).toEqual([]);

    const diff = diffRevision(PUBLISHED, {
      ...PUBLISHED,
      technologies: ["postgres", "next", "next"],
    });
    expect(diff.changes).toEqual({ technologies: ["postgres", "next"] });
  });

  it("tüm etiketlerin kaldırılması boş liste olarak yazılır", () => {
    expect(diffRevision(PUBLISHED, { ...PUBLISHED, technologies: [] }).changes).toEqual({
      technologies: [],
    });
  });

  it("slug ve maturity ad kümesinde yok", () => {
    expect(REVISION_FIELDS).not.toContain("slug");
    expect(REVISION_FIELDS).not.toContain("maturity");
    expect(REVISION_FIELDS).not.toContain("images");
    expect(REVISION_FIELDS).not.toContain("links");
  });
});
