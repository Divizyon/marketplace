import { describe, expect, it } from "vitest";
import { buildReviewQueue, formatOwnerName, getReviewItemHref, UNKNOWN_OWNER_LABEL } from "./queue";

const PRODUCT_A = "00000000-0000-4000-8000-000000000001";
const PRODUCT_B = "00000000-0000-4000-8000-000000000002";
const PRODUCT_DELETED = "00000000-0000-4000-8000-000000000003";
const REVISION_B = "00000000-0000-4000-8000-000000000012";
const REVISION_DELETED = "00000000-0000-4000-8000-000000000013";
const OWNER_A = "00000000-0000-4000-8000-0000000000a1";
const OWNER_B = "00000000-0000-4000-8000-0000000000b2";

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
    ownersByProductId: new Map([
      [PRODUCT_A, { userId: OWNER_A, name: "Örnek Sahip" }],
      [PRODUCT_B, { userId: OWNER_B, name: "İkinci Sahip" }],
    ]),
    sourceLabelsByCode: new Map([
      ["program", "Program"],
      ["hackathon", "Hackathon"],
    ]),
  };

  it("iki kaynağı birleştirir, silinmiş ürün revizyonunu eler ve en eskiden yeniye sıralar", () => {
    const { items, owners } = buildReviewQueue(baseInput);

    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      key: `revision:${REVISION_B}`,
      kind: "revision",
      productId: PRODUCT_B,
      revisionId: REVISION_B,
      name: "Yayındaki Ürün",
      ownerUserId: OWNER_B,
      ownerName: "İkinci Sahip",
      submittedAt: "2026-12-01T08:00:00Z",
      maturity: "live",
      sourceCode: "hackathon",
      sourceLabel: "Hackathon",
      productStatus: "published",
    });
    expect(items[1]).toEqual({
      key: `product:${PRODUCT_A}`,
      kind: "new_submission",
      isResubmission: false,
      productId: PRODUCT_A,
      revisionId: null,
      name: "Yeni Başvuru Ürünü",
      ownerUserId: OWNER_A,
      ownerName: "Örnek Sahip",
      submittedAt: "2026-12-03T10:00:00Z",
      maturity: "beta",
      sourceCode: "program",
      sourceLabel: "Program",
      productStatus: "pending_review",
    });
    // Ürün Sahibi seçenekleri tekil ve ada göre (Türkçe) sıralı: "İ" < "Ö"
    expect(owners).toEqual([
      { userId: OWNER_B, label: "İkinci Sahip" },
      { userId: OWNER_A, label: "Örnek Sahip" },
    ]);
  });

  it("durum ve kaynak filtrelerini uygular", () => {
    const run = (filter: Parameters<typeof buildReviewQueue>[0]["filter"]) =>
      buildReviewQueue({ ...baseInput, filter }).items;

    expect(run({ status: "pending_review" })).toHaveLength(1);
    expect(run({ status: "revision" }).map((i) => i.kind)).toEqual(["revision"]);
    expect(run({ source: "hackathon" }).map((i) => i.productId)).toEqual([PRODUCT_B]);
    expect(run({ status: "pending_review", source: "hackathon" })).toEqual([]);
  });

  it("AC-04: Ürün Sahibi filtresini uygular; seçenekler sahip filtresinden önce üretilir", () => {
    const { items, owners } = buildReviewQueue({ ...baseInput, filter: { owner: OWNER_A } });

    expect(items.map((i) => i.productId)).toEqual([PRODUCT_A]);
    // Seçili sahip ve diğer sahip listede kalır
    expect(owners.map((o) => o.userId)).toEqual([OWNER_B, OWNER_A]);
  });

  it("AC-04: Ürün Sahibi seçenekleri durum ve kaynak filtrelerine uyan satırlardan gelir", () => {
    const { owners } = buildReviewQueue({ ...baseInput, filter: { status: "revision" } });
    expect(owners).toEqual([{ userId: OWNER_B, label: "İkinci Sahip" }]);
  });

  it("kuyrukta olmayan sahip seçilirse boş liste döner", () => {
    const { items } = buildReviewQueue({
      ...baseInput,
      filter: { owner: "00000000-0000-4000-8000-0000000000ff" },
    });
    expect(items).toEqual([]);
  });

  it("aynı sahibin birden çok ürünü tek seçenek üretir; adı okunamayan sahip etiketle listelenir", () => {
    const { owners } = buildReviewQueue({
      ...baseInput,
      ownersByProductId: new Map([
        [PRODUCT_A, { userId: OWNER_A, name: null }],
        [PRODUCT_B, { userId: OWNER_A, name: null }],
      ]),
    });
    expect(owners).toEqual([{ userId: OWNER_A, label: UNKNOWN_OWNER_LABEL }]);
  });

  it("submitted_at boşsa updated_at kullanır ve eşleşmeyen kaynak kodunu olduğu gibi döner", () => {
    const { items, owners } = buildReviewQueue({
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
      ownersByProductId: new Map(),
      sourceLabelsByCode: new Map(),
    });

    expect(items[0]).toMatchObject({
      name: "Adsız ürün",
      submittedAt: "2026-12-04T12:00:00Z",
      sourceLabel: "bilinmeyen_kod",
      ownerUserId: null,
      ownerName: null,
    });
    expect(owners).toEqual([]);
  });
});

describe("formatOwnerName & getReviewItemHref", () => {
  it("ad soyadı birleştirir, boşsa null döner", () => {
    expect(formatOwnerName({ name: "Deniz", surname: "Yılmaz" })).toBe("Deniz Yılmaz");
    expect(formatOwnerName({ name: " ", surname: "" })).toBeNull();
    expect(formatOwnerName(undefined)).toBeNull();
  });

  it("T-019 önizleme yolunu /review/[id] olarak üretir", () => {
    expect(getReviewItemHref({ productId: PRODUCT_A })).toBe(`/review/${PRODUCT_A}`);
  });
});
