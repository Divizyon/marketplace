import "server-only";
import type { EmailMessage } from "@/shared/email/email";

/**
 * Geçmiş dönem / pasif ekip ürününde yönetim devri e-postası (T-091 · US-6.2.4).
 * Düz metindir; alıcı adresi şablonda yer almaz.
 */
export type PastProductTransferEmailInput = {
  product_id: string;
  product_name: string | null | undefined;
  /** `APP_URL` (sonda `/` yok); tanımlı değilse bağlantı satırı eklenmez. */
  app_url?: string;
};

export type PastProductTransferEmailContent = Omit<EmailMessage, "to">;

function displayProductName(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "Ürün";
}

function buildTeamUrl(app_url: string | undefined, product_id: string): string | null {
  const id = product_id.trim();
  if (!app_url || !id) return null;
  return `${app_url}/products/${encodeURIComponent(id)}/team`;
}

export function buildPastProductTransferEmail(
  input: PastProductTransferEmailInput,
): PastProductTransferEmailContent {
  const name = displayProductName(input.product_name);
  const team_url = buildTeamUrl(input.app_url, input.product_id);

  const lines = [
    "Merhaba,",
    "",
    `"${name}" ürününün yönetimi Program Ekibi tarafından size devredildi.`,
    "",
    "Artık ürünün Ürün Sahibi sizsiniz: ürün ekibini yönetebilir, ürünü güncelleyebilir ve sahipliği başka bir ekip üyesine devredebilirsiniz.",
  ];
  if (team_url) {
    lines.push("", `Ürün ekibi: ${team_url}`);
  }
  lines.push("", "Divizyon Marketplace");

  return {
    subject: `Ürün yönetimi size devredildi: ${name}`,
    text: lines.join("\n"),
  };
}
