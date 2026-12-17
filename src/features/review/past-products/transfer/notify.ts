import "server-only";
import { optionalServerEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { create_email_sender, mask_email, type EmailSender } from "@/shared/email/email";
import { get_email_config, type EmailConfig } from "@/shared/email/email-config";
import {
  approval_proof_expires_at,
  is_usable_approval_proof_key,
  sign_approval_proof,
} from "@/shared/proof/proof";
import { buildPastProductTransferEmail } from "./email";
import {
  getOwnershipTransferRecipientRpc,
  type OwnershipTransferRecipient,
} from "./rpc";

/**
 * Geçmiş dönem / pasif ekip yönetim devri e-posta bildirimi (T-091 · US-6.2.4).
 *
 * Yalnızca `admin_transfer_product_ownership` başarıyla tamamlandıktan SONRA çağrılır.
 * Hiçbir durumda fırlatmaz: bildirim hatası devri geri almaz, yalnızca maskeli olarak loglanır.
 * Alıcı adresi `get_ownership_transfer_recipient` RPC'siyle sunucu kanıtı üzerinden okunur ve
 * istemciye hiç dönmez.
 */
export const TRANSFER_RECIPIENT_PROOF_OPERATION =
  "marketplace.get_ownership_transfer_recipient.v1";
export const TRANSFER_RECIPIENT_PROOF_PURPOSE = "ownership_transfer_recipient";

export type PastProductTransferEvent = {
  product_id: string;
  target_user_id: string;
  /** Devri yapan Program Ekibi kullanıcısı (`auth.uid()`). Kanıt bu kişi adına imzalanır. */
  actor_id: string;
  product_name?: string | null;
};

export type PastProductTransferRecipientResult =
  | { ok: true; recipient: OwnershipTransferRecipient | null }
  | { ok: false; error: string };

export type PastProductTransferNotifyDeps = {
  get_recipient?: (event: PastProductTransferEvent) => Promise<PastProductTransferRecipientResult>;
  get_product_name?: (product_id: string) => Promise<string | null>;
  config?: EmailConfig;
  sender?: EmailSender;
  proof_key?: string | undefined;
};

const LOG_PREFIX = "[review/past-products/transfer] transfer_notify";

export function buildTransferRecipientProof(
  input: { user_id: string; product_id: string },
  key: string,
  now_ms: number = Date.now(),
): string {
  const expires_at = approval_proof_expires_at(now_ms);
  const message = [
    TRANSFER_RECIPIENT_PROOF_OPERATION,
    TRANSFER_RECIPIENT_PROOF_PURPOSE,
    input.user_id.toLowerCase(),
    input.product_id.toLowerCase(),
    String(expires_at),
  ].join("\n");
  return JSON.stringify({
    purpose: TRANSFER_RECIPIENT_PROOF_PURPOSE,
    expiresAt: expires_at,
    signature: sign_approval_proof(message, key),
  });
}

export async function notifyPastProductTransfer(
  event: PastProductTransferEvent,
  deps: PastProductTransferNotifyDeps = {},
): Promise<void> {
  try {
    if (!event.product_id || !event.target_user_id || !event.actor_id) {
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
      get_recipient = (e) => readRecipient(e, key);
    }

    const recipient_result = await get_recipient(event);
    if (!recipient_result.ok) {
      console.error(`${LOG_PREFIX}_recipient_failed:`, event.product_id, recipient_result.error);
      return;
    }
    const recipient = recipient_result.recipient;
    const email = recipient?.email.trim();
    if (!recipient || !email) {
      console.info(`${LOG_PREFIX}_no_recipient:`, event.product_id);
      return;
    }
    if (recipient.user_id !== event.target_user_id) {
      console.warn(`${LOG_PREFIX}_recipient_mismatch:`, event.product_id);
      return;
    }

    const product_name =
      event.product_name !== undefined
        ? event.product_name
        : await (deps.get_product_name ?? readProductName)(event.product_id);

    const config = deps.config ?? get_email_config();
    const sender = deps.sender ?? create_email_sender(config);
    const content = buildPastProductTransferEmail({
      product_id: event.product_id,
      product_name,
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

async function readRecipient(
  event: PastProductTransferEvent,
  key: string,
): Promise<PastProductTransferRecipientResult> {
  const supabase = await createClient();
  const proof = buildTransferRecipientProof(
    { user_id: event.actor_id, product_id: event.product_id },
    key,
  );
  const result = await getOwnershipTransferRecipientRpc(supabase, event.product_id, proof);
  if (!result.ok) return { ok: false, error: `${result.error.code ?? ""} ${result.error.message}` };
  return { ok: true, recipient: result.recipient };
}

/** Ürün adı okunamazsa e-posta adsız gider; bildirim bu yüzden durmaz. */
async function readProductName(product_id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .schema("marketplace")
    .from("products")
    .select("name")
    .eq("id", product_id)
    .maybeSingle();
  return data?.name ?? null;
}
