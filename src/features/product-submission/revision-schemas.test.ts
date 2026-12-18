import { describe, expect, it } from "vitest";
import {
  parseRevisionRef,
  parseRevisionSaveVersion,
  prepareRevisionFormData,
  toRevisionValues,
} from "./revision-schemas";
import { REVISION_FIELDS } from "@/shared/revision/revision-fields";
import type { ProductDraft } from "./types";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
const V1 = "2026-12-05T10:00:00.000000+00:00";

function form(values: Record<string, string | string[]>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) =>
    Array.isArray(v) ? v.forEach((item) => fd.append(k, item)) : fd.set(k, v),
  );
  return fd;
}

describe("parseRevisionSaveVersion", () => {
  it("sürüm boşsa açık revizyon yok", () => {
    expect(
      parseRevisionSaveVersion(form({ product_id: PRODUCT_ID, revision_updated_at: "" })),
    ).toEqual({ ok: true, productId: PRODUCT_ID, revisionUpdatedAt: null });
    expect(parseRevisionSaveVersion(form({ product_id: PRODUCT_ID }))).toMatchObject({
      revisionUpdatedAt: null,
    });
  });

  it("geçerli sürümü döner", () => {
    expect(
      parseRevisionSaveVersion(form({ product_id: PRODUCT_ID, revision_updated_at: ` ${V1} ` })),
    ).toEqual({ ok: true, productId: PRODUCT_ID, revisionUpdatedAt: V1 });
  });

  it.each<Record<string, string>>([
    { product_id: "abc", revision_updated_at: "" },
    { product_id: PRODUCT_ID, revision_updated_at: "dün" },
    {},
  ])("geçersiz: %j", (values) => {
    expect(parseRevisionSaveVersion(form(values))).toEqual({ ok: false });
  });
});

describe("parseRevisionRef", () => {
  const valid = { product_id: PRODUCT_ID, revision_id: REVISION_ID, revision_updated_at: V1 };

  it("ürün, revizyon ve sürümü döner", () => {
    expect(parseRevisionRef(form(valid), { requireUpdatedAt: true })).toEqual({
      ok: true,
      productId: PRODUCT_ID,
      revisionId: REVISION_ID,
      revisionUpdatedAt: V1,
    });
  });

  it("sürüm zorunluysa boş ya da bozuk sürüm geçersiz; değilse null", () => {
    const noVersion = form({ product_id: PRODUCT_ID, revision_id: REVISION_ID });
    expect(parseRevisionRef(noVersion, { requireUpdatedAt: true })).toEqual({ ok: false });
    expect(parseRevisionRef(noVersion, { requireUpdatedAt: false })).toMatchObject({
      ok: true,
      revisionUpdatedAt: null,
    });
    expect(
      parseRevisionRef(form({ ...valid, revision_updated_at: "x" }), { requireUpdatedAt: true }),
    ).toEqual({ ok: false });
  });

  it("geçersiz ürün ya da revizyon id'si", () => {
    expect(
      parseRevisionRef(form({ ...valid, revision_id: "1" }), { requireUpdatedAt: false }),
    ).toEqual({ ok: false });
    expect(
      parseRevisionRef(form({ ...valid, product_id: "" }), { requireUpdatedAt: false }),
    ).toEqual({
      ok: false,
    });
  });
});

describe("prepareRevisionFormData", () => {
  it("slug'ı yayındaki değerle değiştirir, maturity'yi kaldırır, diğerlerini korur", () => {
    const input = form({
      name: "Ad",
      slug: "baska-adres",
      maturity: "live",
      technologies: ["t1", "t2"],
    });
    const prepared = prepareRevisionFormData(input, "kampus-rehberi");

    expect(prepared.get("slug")).toBe("kampus-rehberi");
    expect(prepared.has("maturity")).toBe(false);
    expect(prepared.get("name")).toBe("Ad");
    expect(prepared.getAll("technologies")).toEqual(["t1", "t2"]);
  });

  it("slug gönderilmemişse (disabled alan) yayındaki değer eklenir; girdi değişmez", () => {
    const input = form({ name: "Ad", maturity: "beta" });
    const prepared = prepareRevisionFormData(input, "kampus-rehberi");
    expect(prepared.get("slug")).toBe("kampus-rehberi");
    expect(input.has("slug")).toBe(false);
    expect(input.get("maturity")).toBe("beta");
  });
});

describe("toRevisionValues", () => {
  it("ad kümesinin tüm alanlarını doldurur; slug ve maturity taşımaz; formda olmayanlar taşınır (K-5)", () => {
    const draft: ProductDraft = {
      name: "Ad",
      summary: "Özet",
      description: "Açıklama",
      category: "c",
      platforms: ["p"],
      source: "s",
      slug: "adres",
      partner_id: null,
      sprint_id: null,
      technologies: ["t1"],
      maturity: "beta",
      support_email: null,
    };
    const images = [
      {
        storage_key:
          "00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002.webp",
        kind: "cover" as const,
        position: 0,
      },
    ];
    const links = [
      { link_type: "live_demo" as const, title: "Demo", url: "https://demo.example.com" },
    ];
    const values = toRevisionValues(draft, { video_url: "https://youtu.be/x", images, links });
    expect(Object.keys(values).sort()).toEqual([...REVISION_FIELDS].sort());
    expect(values.video_url).toBe("https://youtu.be/x");
    expect(values.images).toEqual(images);
    expect(values.images).not.toBe(images);
    expect(values.links).toEqual(links);
    expect(values.links).not.toBe(links);
    expect(values).not.toHaveProperty("slug");
    expect(values).not.toHaveProperty("maturity");
  });
});
