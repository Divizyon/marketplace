import "server-only";
import { optionalServerEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { create_email_sender, mask_email, type EmailSender } from "@/shared/email/email";
import { get_email_config, type EmailConfig } from "@/shared/email/email-config";
import { is_usable_approval_proof_key } from "@/shared/proof/proof";
import { buildContactNotificationEmail } from "./email-templates";
import { build_contact_recipient_proof } from "./proof";
import { callGetContactNotificationRecipient } from "./rpc";

export type ContactNotifyEvent = {
  recipient_id: string;
  sender_name: string;
  sender_email: string;
  message: string;
};

export type ContactNotifyDependencies = {
  config?: EmailConfig;
  sender?: EmailSender;
  proof_key?: string | undefined;
};

/**
 * İletişim isteği e-posta bildirimi (T-115 · AC-7.2.3-02).
 * `send_contact_request` başarıyla tamamlandıktan sonra çağrılır; hata olursa yutulur ve maskeli
 * loglanır, ziyaretçinin "gönderildi" yanıtı etkilenmez.
 * Alıcı e-postası yalnız sunucu kanıtıyla `get_contact_notification_recipient` üzerinden okunur,
 * istemciye hiç dönmez. Engellenen gönderende RPC boş döner ve e-posta gönderilmez.
 */
export async function notifyContactRecipient(
  event: ContactNotifyEvent,
  deps: ContactNotifyDependencies = {},
): Promise<void> {
  try {
    const key =
      "proof_key" in deps ? deps.proof_key : optionalServerEnv().MARKETPLACE_APPROVAL_PROOF_KEY;
    if (!is_usable_approval_proof_key(key)) {
      console.warn("[participant-profile] contact_notify_proof_key_missing:", event.recipient_id);
      return;
    }

    const proof = build_contact_recipient_proof(
      { recipient_id: event.recipient_id, sender_email: event.sender_email },
      key,
    );
    const supabase = await createClient();
    const recipientRes = await callGetContactNotificationRecipient(supabase, {
      recipient_id: event.recipient_id,
      sender_email: event.sender_email,
      proof,
    });

    if (recipientRes.error) {
      console.error(
        "[participant-profile] contact_notify_recipient_failed:",
        event.recipient_id,
        recipientRes.error.message,
      );
      return;
    }

    const recipient = recipientRes.data;
    if (!recipient?.email) {
      // Engellenen gönderen, kapalı/pasif profil veya 10 dk penceresi dışı: sessizce atla.
      return;
    }

    const config = deps.config ?? get_email_config();
    const sender = deps.sender ?? create_email_sender(config);
    const fullName = [recipient.name, recipient.surname].filter(Boolean).join(" ").trim() || null;
    const content = buildContactNotificationEmail({
      recipient_name: fullName,
      sender_name: event.sender_name,
      sender_email: event.sender_email,
      message: event.message,
      app_url: config.app_url,
    });

    const result = await sender.send({
      to: recipient.email,
      subject: content.subject,
      text: content.text,
    });

    if (result.status === "failed") {
      console.error(
        "[participant-profile] contact_notify_send_failed:",
        mask_email(recipient.email),
        result.error,
      );
    }
  } catch (error) {
    console.error(
      "[participant-profile] contact_notify_unexpected_error:",
      error instanceof Error ? error.message : "unknown",
    );
  }
}
