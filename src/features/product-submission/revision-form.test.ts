import { describe, expect, it } from "vitest";
import { getRevisionView, toRevisionFormValues, toSavedRevision } from "./revision-form";
import type { OpenRevision, PublishedRevisionSource } from "./revision-queries";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
const V1 = "2026-12-05T10:00:00.000000+00:00";

const PUBLISHED: PublishedRevisionSource = {
  id: PRODUCT_ID,
  status: "published",
  updated_at: V1,
  slug: "kampus-rehberi",
  maturity: "beta",
  values: {
    name: "Kampüs Rehberi",
    summary: "Yayındaki özet",
    description: "Yayındaki açıklama",
    category: "cat_a",
    platforms: ["plat_a"],
    source: "src_a",
    partner_id: "partner-1",
    sprint_id: null,
    support_email: "ekip@ornek.com",
    video_url: "https://youtu.be/x",
    technologies: ["t1"],
    images: [],
    links: [],
  },
};

const revision = (overrides: Partial<OpenRevision> = {}): OpenRevision => ({
  id: REVISION_ID,
  product_id: PRODUCT_ID,
  status: "draft",
  changes: {},
  changed_fields: [],
  submitted_at: null,
  updated_at: V1,
  ...overrides,
});

describe("getRevisionView", () => {
  it("açık revizyon yok ya da taslak → edit; incelemede → pending", () => {
    expect(getRevisionView(null)).toBe("edit");
    expect(getRevisionView(revision())).toBe("edit");
    expect(getRevisionView(revision({ status: "pending" }))).toBe("pending");
  });
});

describe("toRevisionFormValues", () => {
  it("açık revizyon yoksa yayındaki değerler; slug ve maturity dahil", () => {
    expect(toRevisionFormValues(PUBLISHED, null)).toEqual({
      name: "Kampüs Rehberi",
      summary: "Yayındaki özet",
      description: "Yayındaki açıklama",
      category: "cat_a",
      platforms: ["plat_a"],
      source: "src_a",
      sprint_id: null,
      partner_id: "partner-1",
      support_email: "ekip@ornek.com",
      technologies: ["t1"],
      slug: "kampus-rehberi",
      maturity: "beta",
    });
  });

  it("taslak revizyonun changes'i yayındaki değerlerin üstüne yazılır; olmayan anahtar kalır", () => {
    const values = toRevisionFormValues(
      PUBLISHED,
      revision({
        changes: { summary: "Yeni özet", technologies: ["t2", "t3"] },
        changed_fields: ["summary", "technologies"],
      }),
    );
    expect(values.summary).toBe("Yeni özet");
    expect(values.technologies).toEqual(["t2", "t3"]);
    expect(values.name).toBe("Kampüs Rehberi");
  });

  it("changes'teki null alanı temizler", () => {
    const values = toRevisionFormValues(
      PUBLISHED,
      revision({ changes: { partner_id: null, support_email: null } }),
    );
    expect(values.partner_id).toBeNull();
    expect(values.support_email).toBeNull();
  });

  it("video_url forma girmez", () => {
    const values = toRevisionFormValues(
      PUBLISHED,
      revision({ changes: { video_url: "https://loom.com/y" } }),
    );
    expect(values).not.toHaveProperty("video_url");
  });
});

describe("toSavedRevision", () => {
  it("yalnızca taslak revizyon; değişiklik bilgisiyle", () => {
    expect(toSavedRevision(null)).toBeNull();
    expect(toSavedRevision(revision({ status: "pending", changed_fields: ["name"] }))).toBeNull();
    expect(toSavedRevision(revision())).toEqual({
      id: REVISION_ID,
      updated_at: V1,
      hasChanges: false,
    });
    expect(toSavedRevision(revision({ changed_fields: ["name"] }))?.hasChanges).toBe(true);
  });
});
