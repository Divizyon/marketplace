import "server-only";
import { optionalServerEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { create_email_sender, mask_email, type EmailSender } from "@/shared/email/email";
import { get_email_config, type EmailConfig } from "@/shared/email/email-config";
import { is_usable_approval_proof_key } from "@/shared/proof/proof";
import { build_transfer_email } from "./transfer-email";
import { build_transfer_recipient_proof } from "./transfer-proof";
import { getActiveParticipants } from "./team-queries";
import { getOwnershipTransferRecipient } from "./team-rpc";

/**
 * Yeni Ürün Sahibi'ne devir bildirimi (T-017 · AC-1.7.2-03). Kanal e-posta (Ömer Faruk kararı, 12 Ara);
 * gönderici `shared/email` (Resend; production dışında izin listesi).
 *
 * Yalnızca `transfer_product_ownership` `true` döndükten SONRA çağrılır (divizyon-veri
 * sahiplik-devri.md). Hiçbir durumda fırlatmaz: bildirim hatası devri geri almaz, yalnızca kaydedilir
 * (AGENTS.md · Mimari ve güvenlik). Adres istemciye hiç dönmez, loglarda maskelenir.
 *
 * Alıcı `get_ownership_transfer_recipient` ile sunucu kanıtıyla okunur (`transfer-proof.ts`,
 * divizyon-veri #222). Kanıt anahtarı yoksa bildirim atlanır, devir etkilenmez.
 */
export type OwnershipTransferEvent = {
  product_id: string;
  new_owner_id: string;
  /** Devri yapan eski sahip (oturumdaki kullanıcı). Kanıt bu kişi adına imzalanır. */
  actor_id: string;
  product_name?: string | null;
  previous_owner_name?: string | null;
};

export type TransferRecipient = { user_id: string; email: string };

export type TransferRecipientResult =
  { ok: true; recipient: TransferRecipient | null } | { ok: false; error: string };

export type TransferNotifyDependencies = {
  get_recipient?: (event: OwnershipTransferEvent) => Promise<TransferRecipientResult>;
  /** Ürün adı ve devreden kişinin adı; olayda yoksa okunur. */
  get_names?: (
    event: OwnershipTransferEvent,
  ) => Promise<{ product_name: string | null; previous_owner_name: string | null }>;
  config?: EmailConfig;
  sender?: EmailSender;
  proof_key?: string | undefined;
};

const LOG_PREFIX = "[product-submission] transfer_notify";

export async function notify_ownership_transfer(
  event: OwnershipTransferEvent,
  deps: TransferNotifyDependencies = {},
): Promise<void> {
  try {
    if (!event.product_id || !event.new_owner_id || !event.actor_id) {
      console.warn(`${LOG_PREFIX}_missing_context:`, event.product_id);
      return;
    }

    let get_recipient = deps.get_recipient;
    if (!get_recipient) {
      const key =
        "proof_key" in deps ? deps.proof_key : optionalServerEnv().MARKETPLACE_APPROVAL_PROOF_KEY;
      if (!is_usable_approval_proof_key(key)) {
        console.warn(`${LOG_PREFIX}_proof_key_missing:`, event.product_id);
        return;
      }
      get_recipient = (e) => read_recipient(e, key);
    }

    const recipient_result = await get_recipient(event);
    if (!recipient_result.ok) {
      console.error(`${LOG_PREFIX}_recipient_failed:`, event.product_id, recipient_result.error);
      return;
    }
    const recipient = recipient_result.recipient;
    const email = recipient?.email.trim();
    // Boş sonuç devrin başarısız olduğu anlamına gelmez (süre, sahiplik ya da adres koşulu).
    if (!recipient || !email) {
      console.info(`${LOG_PREFIX}_no_recipient:`, event.product_id);
      return;
    }
    // Fonksiyon son devrin alıcısını döner; bu istekteki yeni sahip değilse gönderilmez.
    if (recipient.user_id !== event.new_owner_id) {
      console.warn(`${LOG_PREFIX}_recipient_mismatch:`, event.product_id);
      return;
    }

    const names =
      event.product_name !== undefined && event.previous_owner_name !== undefined
        ? { product_name: event.product_name, previous_owner_name: event.previous_owner_name }
        : await (deps.get_names ?? read_names)(event);

    const config = deps.config ?? get_email_config();
    const sender = deps.sender ?? create_email_sender(config);
    const content = build_transfer_email({
      product_id: event.product_id,
      product_name: event.product_name ?? names.product_name,
      previous_owner_name: event.previous_owner_name ?? names.previous_owner_name,
      app_url: config.app_url,
    });

    const result = await sender.send({ to: email, subject: content.subject, text: content.text });
    if (result.status === "failed") {
      console.error(`${LOG_PREFIX}_send_failed:`, event.product_id, mask_email(email));
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "bilinmeyen hata";
    console.error(`${LOG_PREFIX}_failed:`, event.product_id, message);
  }
}

async function read_recipient(
  event: OwnershipTransferEvent,
  key: string,
): Promise<TransferRecipientResult> {
  const supabase = await createClient();
  const proof = build_transfer_recipient_proof(
    { user_id: event.actor_id, product_id: event.product_id },
    key,
  );
  const result = await getOwnershipTransferRecipient(supabase, event.product_id, proof);
  if (!result.ok) return { ok: false, error: `${result.error.code ?? ""} ${result.error.message}` };
  return { ok: true, recipient: result.recipient };
}

/** Ad okunamazsa e-posta adsız gider; bildirim bu yüzden durmaz. */
async function read_names(event: OwnershipTransferEvent) {
  const supabase = await createClient();
  const [product, participants] = await Promise.all([
    supabase
      .schema("marketplace")
      .from("products")
      .select("name")
      .eq("id", event.product_id)
      .maybeSingle(),
    getActiveParticipants(supabase),
  ]);
  return {
    product_name: product.data?.name ?? null,
    previous_owner_name: participants.ok
      ? (participants.data.find((p) => p.id === event.actor_id)?.fullName ?? null)
      : null,
  };
}
