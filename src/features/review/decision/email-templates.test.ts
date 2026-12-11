import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { build_approval_email } = await import("./email-templates");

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
