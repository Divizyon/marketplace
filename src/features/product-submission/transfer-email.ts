import "server-only";
import type { EmailMessage } from "@/shared/email/email";

/**
 * Yeni Ürün Sahibi'ne giden devir e-postası (T-017 · AC-1.7.2-03). Kanal e-posta (Ömer Faruk kararı,
 * 12 Ara); gönderim `transfer-notify.ts`'tedir. Düz metindir, alıcı adresi burada yer almaz.
 */
export type TransferEmailInput = {
  product_id: string;
  product_name: string | null | undefined;
  /** Devreden eski sahibin "Ad Soyad"ı; bilinmiyorsa satır kişisiz yazılır. */
  previous_owner_name: string | null | undefined;
  /** `APP_URL` (sonda `/` yok); tanımlı değilse bağlantı satırı eklenmez. */
  app_url?: string;
};

export type TransferEmailContent = Omit<EmailMessage, "to">;

function display_product_name(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "Ürün";
}

function build_team_url(app_url: string | undefined, product_id: string): string | null {
  const id = product_id.trim();
  if (!app_url || !id) return null;
  return `${app_url}/products/${encodeURIComponent(id)}/team`;
}

export function build_transfer_email(input: TransferEmailInput): TransferEmailContent {
  const name = display_product_name(input.product_name);
  const previous_owner = input.previous_owner_name?.trim();
  const team_url = build_team_url(input.app_url, input.product_id);

  const lines = [
    "Merhaba,",
    "",
    previous_owner
      ? `"${name}" ürününün sahipliği ${previous_owner} tarafından size devredildi.`
      : `"${name}" ürününün sahipliği size devredildi.`,
    "",
    "Artık ürünün Ürün Sahibi sizsiniz: ekibe üye ekleyip çıkarabilir, taslağı silebilir ve sahipliği başka bir ekip üyesine devredebilirsiniz. Ürünün durumu ve bilgileri değişmedi.",
  ];
  if (team_url) {
    lines.push("", `Ürün ekibi: ${team_url}`);
  }
  lines.push("", "Divizyon Marketplace");

  return {
    subject: `Ürün sahipliği size devredildi: ${name}`,
    text: lines.join("\n"),
  };
}
