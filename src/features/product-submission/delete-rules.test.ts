import { describe, expect, it } from "vitest";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { canDeleteProduct } from "./delete-rules";

describe("canDeleteProduct", () => {
  it("taslak + Ürün Sahibi: silinebilir (AC-1.1.4-01)", () => {
    expect(canDeleteProduct("draft", true)).toBe(true);
  });

  it("taslak + ekip üyesi (Ürün Sahibi değil): silinemez", () => {
    expect(canDeleteProduct("draft", false)).toBe(false);
  });

  it.each(["pending_review", "published", "unpublished", "archived"] as const)(
    "%s + Ürün Sahibi: silinemez",
    (status) => {
      expect(canDeleteProduct(status, true)).toBe(false);
    },
  );

  it("Ürün Sahibi olmayan hiçbir durumda silemez", () => {
    for (const status of Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]) {
      expect(canDeleteProduct(status, false)).toBe(false);
    }
  });
});
