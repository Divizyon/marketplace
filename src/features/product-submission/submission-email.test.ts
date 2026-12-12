import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { build_submission_email } = await import("./submission-email");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

describe("build_submission_email", () => {
  it("konu ürün adını, metin inceleme bağlantısını içerir", () => {
    const email = build_submission_email({
      product_id: PRODUCT_ID,
      product_name: "  Örnek Ürün ",
      app_url: "https://marketplace.example.test",
    });
    expect(email.subject).toBe("İncelemeye yeni ürün gönderildi: Örnek Ürün");
    expect(email.text).toContain('"Örnek Ürün" ürünü incelemeye gönderildi');
    expect(email.text).toContain(`İnceleme: https://marketplace.example.test/review/${PRODUCT_ID}`);
  });

  it("APP_URL yoksa bağlantı satırı eklenmez", () => {
    const email = build_submission_email({ product_id: PRODUCT_ID, product_name: "Örnek" });
    expect(email.text).not.toContain("İnceleme:");
    expect(email.text).not.toContain("/review/");
  });

  it("ad boşsa 'Ürün' yazar", () => {
    const email = build_submission_email({
      product_id: PRODUCT_ID,
      product_name: "   ",
      app_url: "https://marketplace.example.test",
    });
    expect(email.subject).toBe("İncelemeye yeni ürün gönderildi: Ürün");
  });
});
