import "server-only";

export type ApprovalEmailInput = {
  kind: "published" | "revision_approved";
  product_name: string | null | undefined;
  product_slug?: string | null;
  app_url?: string;
};

export type EmailContent = {
  subject: string;
  text: string;
};

function display_product_name(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "Ürününüz";
}

function build_showcase_url(
  app_url: string | undefined,
  product_slug: string | null | undefined,
): string | null {
  const slug = product_slug?.trim();
  if (!app_url || !slug) return null;
  return `${app_url}/showcase/${encodeURIComponent(slug)}`;
}

/** Onay e-postası (T-020 · ilk yayın ve revizyon onayı). */
export function build_approval_email(input: ApprovalEmailInput): EmailContent {
  const name = display_product_name(input.product_name);
  const showcase_url = build_showcase_url(input.app_url, input.product_slug);

  if (input.kind === "revision_approved") {
    const lines = [
      "Merhaba,",
      "",
      `"${name}" ürünü için gönderdiğiniz güncelleme Program Ekibi tarafından onaylandı ve Marketplace vitrinine yansıtıldı.`,
    ];
    if (showcase_url) {
      lines.push("", `Ürün sayfası: ${showcase_url}`);
    }
    lines.push("", "Divizyon Marketplace");
    return {
      subject: `Ürün güncellemeniz onaylandı: ${name}`,
      text: lines.join("\n"),
    };
  }

  const lines = [
    "Merhaba,",
    "",
    `"${name}" ürününüz Program Ekibi tarafından onaylandı ve Marketplace vitrininde yayımlandı.`,
  ];
  if (showcase_url) {
    lines.push("", `Ürün sayfası: ${showcase_url}`);
  }
  lines.push("", "Divizyon Marketplace");
  return {
    subject: `Ürününüz yayımlandı: ${name}`,
    text: lines.join("\n"),
  };
}
