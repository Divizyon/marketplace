import "server-only";
import { REVISION_FIELDS, type RevisionField } from "@/shared/revision/revision-fields";
import { revisionFieldLabel } from "../preview/field-labels";

export type ApprovalEmailInput = {
  kind: "published" | "revision_approved";
  product_name: string | null | undefined;
  product_slug?: string | null;
  app_url?: string;
};

export type RejectionEmailInput = {
  kind: "rejected" | "revision_rejected";
  product_id: string;
  product_name: string | null | undefined;
  reason: string;
  rejected_fields?: string[] | null;
  app_url?: string;
};

const VALID_FIELD_SET: ReadonlySet<string> = new Set<string>([...REVISION_FIELDS, "images"]);

function format_rejected_field_labels(fields: string[] | null | undefined): string[] {
  if (!fields || fields.length === 0) return [];
  return fields
    .filter((field): field is RevisionField | "images" => VALID_FIELD_SET.has(field))
    .map((field) => revisionFieldLabel(field));
}

function build_product_edit_url(app_url: string | undefined, product_id: string): string | null {
  const id = product_id.trim();
  if (!app_url || !id) return null;
  return `${app_url}/products/${encodeURIComponent(id)}`;
}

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

/** Ret e-postası (T-021 · başvuru ve revizyon reddi). Gerekçe düz metin olarak yer alır. */
export function build_rejection_email(input: RejectionEmailInput): EmailContent {
  const name = display_product_name(input.product_name);
  const edit_url = build_product_edit_url(input.app_url, input.product_id);
  const field_labels = format_rejected_field_labels(input.rejected_fields);
  const is_revision = input.kind === "revision_rejected";

  const lines = [
    "Merhaba,",
    "",
    is_revision
      ? `"${name}" ürünü için gönderdiğiniz güncelleme Program Ekibi tarafından geri çevrildi. Yayındaki mevcut sürüm korunmaktadır.`
      : `"${name}" ürününüz Program Ekibi tarafından geri çevrildi. Gerekli düzenlemeleri yapıp yeniden incelemeye gönderebilirsiniz.`,
    "",
    "Gerekçe:",
    input.reason.trim(),
  ];

  if (field_labels.length > 0) {
    lines.push("", `İşaretlenen alanlar: ${field_labels.join(", ")}`);
  }

  if (edit_url) {
    lines.push("", `Ürünü düzenle: ${edit_url}`);
  }

  lines.push("", "Divizyon Marketplace");

  return {
    subject: is_revision
      ? `Ürün güncellemeniz geri çevrildi: ${name}`
      : `Ürününüz geri çevrildi: ${name}`,
    text: lines.join("\n"),
  };
}
