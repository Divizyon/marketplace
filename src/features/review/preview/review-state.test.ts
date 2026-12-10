import { describe, expect, it } from "vitest";
import {
  NOTICE_NOTHING_PENDING,
  NOTICE_REVISION_CLOSED,
  NOTICE_REVISION_WITHDRAWN,
  NOTICE_SUBMISSION_WITHDRAWN,
  resolvePreviewState,
} from "./review-state";

describe("resolvePreviewState", () => {
  it("İnceleme Bekliyor ürün: ilk yayın başvurusu, işlem yapılabilir", () => {
    expect(resolvePreviewState("pending_review", null)).toEqual({
      kind: "submission",
      actionable: true,
      notice: null,
    });
  });

  it("yayındaki ürün + bekleyen revizyon: revizyon, işlem yapılabilir", () => {
    expect(resolvePreviewState("published", "pending")).toEqual({
      kind: "revision",
      actionable: true,
      notice: null,
    });
  });

  it("geri çekilmiş revizyon: butonlar pasif, geri çekilme mesajı", () => {
    expect(resolvePreviewState("published", "withdrawn")).toEqual({
      kind: "revision",
      actionable: false,
      notice: NOTICE_REVISION_WITHDRAWN,
    });
  });

  it.each(["approved", "rejected", "cancelled", "draft"])("revizyon %s ise pasif", (status) => {
    expect(resolvePreviewState("published", status)).toEqual({
      kind: "revision",
      actionable: false,
      notice: NOTICE_REVISION_CLOSED,
    });
  });

  it("taslağa dönmüş ürün (başvuru geri çekilmiş): pasif", () => {
    expect(resolvePreviewState("draft", null)).toEqual({
      kind: "submission",
      actionable: false,
      notice: NOTICE_SUBMISSION_WITHDRAWN,
    });
  });

  it.each(["published", "unpublished", "archived"] as const)(
    "%s ürün, revizyon yoksa: bekleyen başvuru yok",
    (status) => {
      expect(resolvePreviewState(status, null)).toEqual({
        kind: "submission",
        actionable: false,
        notice: NOTICE_NOTHING_PENDING,
      });
    },
  );

  describe("kendi ekibinin ürünü (PO 10 Ara · T-002)", () => {
    const OWN = "Kendi ekibinizin ürünü için karar veremezsiniz";

    it("işlem yapılabilir başvuru ve revizyon pasifleşir, PO metni gösterilir", () => {
      expect(resolvePreviewState("pending_review", null, true)).toEqual({
        kind: "submission",
        actionable: false,
        notice: OWN,
        own_team: true,
      });
      expect(resolvePreviewState("published", "pending", true)).toEqual({
        kind: "revision",
        actionable: false,
        notice: OWN,
        own_team: true,
      });
    });

    it("diğer durumların mesajları değişmez", () => {
      expect(resolvePreviewState("published", "withdrawn", true)).toEqual(
        resolvePreviewState("published", "withdrawn"),
      );
      expect(resolvePreviewState("draft", null, true)).toEqual(resolvePreviewState("draft", null));
      expect(resolvePreviewState("archived", null, true)).toEqual(
        resolvePreviewState("archived", null),
      );
    });
  });
});
