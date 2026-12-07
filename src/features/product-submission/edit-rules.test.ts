import { describe, expect, it } from "vitest";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { getEditMode, type EditMode } from "./edit-rules";

const expected: Record<ProductStatus, EditMode> = {
  draft: "open",
  unpublished: "open",
  pending_review: "locked",
  published: "revision",
  archived: "archived",
};

describe("getEditMode", () => {
  it.each(Object.entries(expected))("%s → %s", (status, mode) => {
    expect(getEditMode(status as ProductStatus)).toBe(mode);
  });

  it("her durum kodu için kural tanımlı", () => {
    expect(Object.keys(expected).sort()).toEqual(Object.keys(PRODUCT_STATUS_LABELS).sort());
  });
});
