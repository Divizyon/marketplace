import { describe, expect, it } from "vitest";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { canSubmitFrom } from "./submit-rules";

describe("canSubmitFrom (T-025 · AC-2.5.2-01)", () => {
  it.each(["draft", "unpublished"] as const)("%s gönderilebilir", (status) => {
    expect(canSubmitFrom(status)).toBe(true);
  });

  it("diğer durumlar gönderilemez", () => {
    for (const status of Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]) {
      if (status !== "draft" && status !== "unpublished") expect(canSubmitFrom(status)).toBe(false);
    }
  });
});
