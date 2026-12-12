import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { build_transfer_email } = await import("./transfer-email");

// Sentetik veri.
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

describe("build_transfer_email (T-017 · AC-1.7.2-03)", () => {
  it("konu ve metinde ürün adı ile devreden kişi yer alır, ekip sayfası bağlantısı eklenir", () => {
    const email = build_transfer_email({
      product_id: PRODUCT_ID,
      product_name: "Görev Takip",
      previous_owner_name: "Ayşe Yılmaz",
      app_url: "https://marketplace.example.test",
    });
    expect(email.subject).toBe("Ürün sahipliği size devredildi: Görev Takip");
    expect(email.text).toContain(
      '"Görev Takip" ürününün sahipliği Ayşe Yılmaz tarafından size devredildi.',
    );
    expect(email.text).toContain(`https://marketplace.example.test/products/${PRODUCT_ID}/team`);
    expect(email.text).toContain("Ürünün durumu ve bilgileri değişmedi.");
  });

  it("devreden kişi bilinmiyorsa cümle kişisiz kurulur", () => {
    const email = build_transfer_email({
      product_id: PRODUCT_ID,
      product_name: "Görev Takip",
      previous_owner_name: null,
    });
    expect(email.text).toContain('"Görev Takip" ürününün sahipliği size devredildi.');
    expect(email.text).not.toContain("tarafından");
  });

  it("APP_URL tanımlı değilse bağlantı satırı eklenmez", () => {
    const email = build_transfer_email({
      product_id: PRODUCT_ID,
      product_name: "Görev Takip",
      previous_owner_name: "Ayşe Yılmaz",
      app_url: undefined,
    });
    expect(email.text).not.toContain("/products/");
  });

  it("taslakta ad boşsa genel ad kullanılır", () => {
    const email = build_transfer_email({
      product_id: PRODUCT_ID,
      product_name: "  ",
      previous_owner_name: undefined,
    });
    expect(email.subject).toBe("Ürün sahipliği size devredildi: Ürün");
  });
});
