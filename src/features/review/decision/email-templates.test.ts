import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { build_approval_email, build_rejection_email } = await import("./email-templates");

describe("build_approval_email (T-020)", () => {
  it("ilk yayın e-postasında ürün adı ve APP_URL tanımlıysa vitrin bağlantısı yer alır", () => {
    const email = build_approval_email({
      kind: "published",
      product_name: "Görev Takip",
      product_slug: "gorev-takip",
      app_url: "https://marketplace.divizyon.dev",
    });
    expect(email.subject).toBe("Ürününüz yayımlandı: Görev Takip");
    expect(email.text).toContain('"Görev Takip" ürününüz Program Ekibi tarafından onaylandı');
    expect(email.text).toContain("https://marketplace.divizyon.dev/showcase/gorev-takip");
  });

  it("APP_URL tanımlı değilse bağlantı satırı eklenmez", () => {
    const email = build_approval_email({
      kind: "published",
      product_name: "Görev Takip",
      product_slug: "gorev-takip",
      app_url: undefined,
    });
    expect(email.text).not.toContain("/showcase/");
  });

  it("revizyon onayı ayrı konu ve metin kullanır", () => {
    const email = build_approval_email({
      kind: "revision_approved",
      product_name: "Görev Takip",
      product_slug: "gorev-takip",
      app_url: "https://marketplace.divizyon.dev",
    });
    expect(email.subject).toBe("Ürün güncellemeniz onaylandı: Görev Takip");
    expect(email.text).toContain("gönderdiğiniz güncelleme Program Ekibi tarafından onaylandı");
    expect(email.text).toContain("https://marketplace.divizyon.dev/showcase/gorev-takip");
  });
});

describe("build_rejection_email (T-021)", () => {
  const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

  it("başvuru reddinde gerekçe düz metin, işaretli alanlar Türkçe adlarıyla ve APP_URL varsa link yer alır", () => {
    const reason = "Açıklama <script>alert(1)</script> yetersiz ve bağlantılar çalışmıyor.";
    const email = build_rejection_email({
      kind: "rejected",
      product_id: PRODUCT_ID,
      product_name: "Görev Takip",
      reason,
      rejected_fields: ["name", "video_url", "links"],
      app_url: "https://marketplace.divizyon.dev",
    });

    expect(email.subject).toBe("Ürününüz geri çevrildi: Görev Takip");
    expect(email.text).toContain(reason);
    expect(email.text).toContain("İşaretlenen alanlar: Ürün adı, Tanıtım videosu, Bağlantılar");
    expect(email.text).toContain(`https://marketplace.divizyon.dev/products/${PRODUCT_ID}`);
  });

  it("revizyon reddi ayrı konu ve metin kullanır; APP_URL yoksa link eklenmez", () => {
    const email = build_rejection_email({
      kind: "revision_rejected",
      product_id: PRODUCT_ID,
      product_name: "Görev Takip",
      reason: "Güncellenen açıklama eksik bilgi içeriyor.",
      rejected_fields: null,
      app_url: undefined,
    });

    expect(email.subject).toBe("Ürün güncellemeniz geri çevrildi: Görev Takip");
    expect(email.text).toContain("Yayındaki mevcut sürüm korunmaktadır.");
    expect(email.text).not.toContain("İşaretlenen alanlar:");
    expect(email.text).not.toContain("/products/");
  });
});
