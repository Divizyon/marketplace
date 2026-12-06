import { describe, expect, it } from "vitest";
import { buildReviewQueue, formatApplicantName, getReviewItemHref } from "./queue";

const PRODUCT_A = "00000000-0000-4000-8000-000000000001";
const PRODUCT_B = "00000000-0000-4000-8000-000000000002";
const PRODUCT_DELETED = "00000000-0000-4000-8000-000000000003";
const REVISION_B = "00000000-0000-4000-8000-000000000012";
const REVISION_DELETED = "00000000-0000-4000-8000-000000000013";

describe("buildReviewQueue", () => {
  const baseInput = {
    pendingProducts: [
      {
        id: PRODUCT_A,
        name: "Yeni Başvuru Ürünü",
        maturity: "beta",
        source: "program",
        status: "pending_review",
        submitted_at: "2026-12-03T10:00:00Z",
        updated_at: "2026-12-03T10:00:00Z",
      },
    ],
    pendingRevisions: [
      {
        id: REVISION_B,
        product_id: PRODUCT_B,
        status: "pending",
        submitted_at: "2026-12-01T08:00:00Z",
        updated_at: "2026-12-02T09:00:00Z",
      },
      {
        id: REVISION_DELETED,
        product_id: PRODUCT_DELETED,
        status: "pending",
        submitted_at: "2026-11-30T08:00:00Z",
        updated_at: "2026-11-30T08:00:00Z",
      },
    ],
    revisionProducts: [
      {
        id: PRODUCT_B,
        name: "Yayındaki Ürün",
        maturity: "live",
        source: "hackathon",
        status: "published",
        is_deleted: false,
      },
      {
        id: PRODUCT_DELETED,
        name: "Silinmiş Ürün",
        maturity: "demo",
        source: "program",
        status: "published",
        is_deleted: true,
      },
    ],
    ownerNamesByProductId: new Map([
      [PRODUCT_A, "Örnek Sahip"],
      [PRODUCT_B, "İkinci Sahip"],
    ]),
    sourceLabelsByCode: new Map([
      ["program", "Program"],
      ["hackathon", "Hackathon"],
    ]),
  };

  it("iki kaynağı birleştirir, silinmiş ürün revizyonunu eler ve en eskiden yeniye sıralar", () => {
    const items = buildReviewQueue(baseInput);

    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      key: `revision:${REVISION_B}`,
      kind: "revision",
      productId: PRODUCT_B,
      revisionId: REVISION_B,
      name: "Yayındaki Ürün",
      applicantName: "İkinci Sahip",
      submittedAt: "2026-12-01T08:00:00Z",
      maturity: "live",
      sourceCode: "hackathon",
      sourceLabel: "Hackathon",
      productStatus: "published",
    });
    expect(items[1]).toEqual({
      key: `product:${PRODUCT_A}`,
      kind: "new_submission",
      productId: PRODUCT_A,
      revisionId: null,
      name: "Yeni Başvuru Ürünü",
      applicantName: "Örnek Sahip",
      submittedAt: "2026-12-03T10:00:00Z",
      maturity: "beta",
      sourceCode: "program",
      sourceLabel: "Program",
      productStatus: "pending_review",
    });
  });

  it("durum ve kaynak filtrelerini uygular", () => {
    expect(buildReviewQueue({ ...baseInput, filter: { status: "pending_review" } })).toHaveLength(
      1,
    );
    expect(
      buildReviewQueue({ ...baseInput, filter: { status: "revision" } }).map((i) => i.kind),
    ).toEqual(["revision"]);
    expect(
      buildReviewQueue({ ...baseInput, filter: { source: "hackathon" } }).map((i) => i.productId),
    ).toEqual([PRODUCT_B]);
    expect(
      buildReviewQueue({
        ...baseInput,
        filter: { status: "pending_review", source: "hackathon" },
      }),
    ).toEqual([]);
  });

  it("submitted_at boşsa updated_at kullanır ve eşleşmeyen kaynak kodunu olduğu gibi döner", () => {
    const items = buildReviewQueue({
      pendingProducts: [
        {
          id: PRODUCT_A,
          name: null,
          maturity: null,
          source: "bilinmeyen_kod",
          status: "pending_review",
          submitted_at: null,
          updated_at: "2026-12-04T12:00:00Z",
        },
      ],
      pendingRevisions: [],
      revisionProducts: [],
      ownerNamesByProductId: new Map(),
      sourceLabelsByCode: new Map(),
    });

    expect(items[0]).toMatchObject({
      name: "Adsız ürün",
      submittedAt: "2026-12-04T12:00:00Z",
      sourceLabel: "bilinmeyen_kod",
      applicantName: null,
    });
  });
});

describe("formatApplicantName & getReviewItemHref", () => {
  it("ad soyadı birleştirir, boşsa null döner", () => {
    expect(formatApplicantName({ name: "Deniz", surname: "Yılmaz" })).toBe("Deniz Yılmaz");
    expect(formatApplicantName({ name: " ", surname: "" })).toBeNull();
    expect(formatApplicantName(undefined)).toBeNull();
  });

  it("T-019 önizleme yolunu /review/[id] olarak üretir", () => {
    expect(getReviewItemHref({ productId: PRODUCT_A })).toBe(`/review/${PRODUCT_A}`);
  });
});
