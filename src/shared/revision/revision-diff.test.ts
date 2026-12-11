import { describe, expect, it } from "vitest";
import {
  diffRevision,
  normalizeRevisionImages,
  sameRevisionImages,
  sameRevisionLinks,
} from "./revision-diff";
import { REVISION_FIELDS, type RevisionImage, type RevisionValues } from "./revision-fields";

const PRODUCT_ID = "00000000-0000-4000-8000-0000000000aa";
const key = (n: number) =>
  `${PRODUCT_ID}/00000000-0000-4000-8000-${String(n).padStart(12, "0")}.jpg`;
const cover = (n = 1): RevisionImage => ({ storage_key: key(n), kind: "cover", position: 0 });
const shot = (n: number, position: number): RevisionImage => ({
  storage_key: key(n),
  kind: "gallery",
  position,
});

const PUBLISHED: RevisionValues = {
  name: "Kampüs Rehberi",
  summary: "Kampüste yolunu bulmak için etkileşimli harita uygulaması.",
  description: "Uzun açıklama.\nİkinci satır.",
  category: "education",
  platforms: ["web"],
  source: "program",
  partner_id: "00000000-0000-4000-8000-000000000001",
  sprint_id: null,
  support_email: "ekip@ornek.com",
  video_url: "https://ornek.com/video",
  technologies: ["react", "postgres"],
  images: [cover(), shot(2, 1), shot(3, 2)],
  links: [
    { link_type: "live_demo", title: "Canlı demo", url: "https://demo.ornek.com" },
    { link_type: "source_code", title: "Kaynak", url: "https://git.ornek.com/urun" },
  ],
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

  it("sprint_id (id türü, T-001) null ↔ sayı değişikliği yakalanır; aynı değer değişiklik değil", () => {
    const withSprint = { ...PUBLISHED, sprint_id: 4 };
    expect(diffRevision(PUBLISHED, withSprint).changes).toEqual({ sprint_id: 4 });
    expect(diffRevision(withSprint, PUBLISHED).changes).toEqual({ sprint_id: null });
    expect(diffRevision(withSprint, { ...withSprint }).changed_fields).toEqual([]);
    expect(diffRevision(PUBLISHED, withSprint).changed_fields).toEqual(["sprint_id"]);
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

  it("görsel listesi: yalnızca sıra numarası boşluğu farkı değişiklik sayılmaz", () => {
    const gaps = [shot(3, 9), shot(2, 4), cover()];
    expect(diffRevision(PUBLISHED, { ...PUBLISHED, images: gaps }).changed_fields).toEqual([]);
  });

  it("görsel listesi değişince kanonik biçimde tam liste yazılır", () => {
    const diff = diffRevision(PUBLISHED, {
      ...PUBLISHED,
      name: "Yeni Ad",
      images: [shot(3, 5), cover(9), shot(2, 7)],
    });
    expect(diff.changed_fields).toEqual(["name", "images"]);
    expect(diff.changes.images).toEqual([cover(9), shot(3, 1), shot(2, 2)]);
  });

  it("galeri sırası, kapak ya da dosya kümesi farkı değişikliktir", () => {
    const changed = (images: RevisionImage[]) =>
      diffRevision(PUBLISHED, { ...PUBLISHED, images }).changed_fields;
    expect(changed([cover(), shot(3, 1), shot(2, 2)])).toEqual(["images"]);
    expect(changed([shot(2, 1), shot(3, 2)])).toEqual(["images"]);
    expect(changed([cover(), shot(2, 1)])).toEqual(["images"]);
    expect(changed([])).toEqual(["images"]);
  });

  it("slug ve maturity ad kümesinde yok; images sondan bir önce, links en sonda (T-009)", () => {
    expect(REVISION_FIELDS).not.toContain("slug");
    expect(REVISION_FIELDS).not.toContain("maturity");
    expect(REVISION_FIELDS.at(-2)).toBe("images");
    expect(REVISION_FIELDS.at(-1)).toBe("links");
  });
});

describe("normalizeRevisionImages / sameRevisionImages", () => {
  it("kapak önce, galeri 1'den ardışık", () => {
    expect(normalizeRevisionImages([shot(3, 7), cover(), shot(2, 4)])).toEqual([
      cover(),
      shot(2, 1),
      shot(3, 2),
    ]);
  });

  it("aynı dosya, tür ve sıra eşittir", () => {
    const live = [cover(), shot(2, 1), shot(3, 2)];
    expect(sameRevisionImages(live, [shot(3, 9), shot(2, 5), cover()])).toBe(true);
    expect(sameRevisionImages(live, [cover(), shot(3, 1), shot(2, 2)])).toBe(false);
    expect(sameRevisionImages(live, [cover(9), shot(2, 1), shot(3, 2)])).toBe(false);
  });
});

describe("bağlantılar (T-009)", () => {
  const [demo, code] = PUBLISHED.links;

  it("sıra ve boşluk farkı değişiklik değil", () => {
    expect(sameRevisionLinks(PUBLISHED.links, [code, { ...demo, title: " Canlı demo " }])).toBe(
      true,
    );
    expect(diffRevision(PUBLISHED, { ...PUBLISHED, links: [code, demo] }).changed_fields).toEqual(
      [],
    );
  });

  it("adres, başlık ya da tür değişince önerilen tam liste kanonik biçimde yazılır", () => {
    const store = {
      link_type: "app_store" as const,
      title: " Mağaza ",
      url: "https://apps.apple.com/app/id1",
    };
    const { changes, changed_fields } = diffRevision(PUBLISHED, {
      ...PUBLISHED,
      links: [code, store],
    });
    expect(changed_fields).toEqual(["links"]);
    expect(changes.links).toEqual([{ ...store, title: "Mağaza" }, code]);
  });

  it("bağlantının kaldırılması değişikliktir", () => {
    expect(diffRevision(PUBLISHED, { ...PUBLISHED, links: [demo] }).changes.links).toEqual([demo]);
  });
});
