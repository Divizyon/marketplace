import "server-only";
import { optionalServerEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { create_email_sender, type EmailSender } from "@/shared/email/email";
import { get_email_config, type EmailConfig } from "@/shared/email/email-config";
import { build_approval_email, build_rejection_email } from "./email-templates";
import { is_usable_approval_proof_key } from "@/shared/proof/proof";
import { build_recipients_proof } from "./proof";
import { get_product_notification_meta } from "./queries";
import { call_get_product_notification_recipients } from "./rpc";

export type DecisionEvent =
  | {
      kind: "published" | "revision_approved";
      product_id: string;
      actor_id: string;
      product_name?: string | null;
      product_slug?: string | null;
      revision_id?: string;
    }
  | {
      kind: "rejected" | "revision_rejected";
      product_id: string;
      actor_id: string;
      product_name?: string | null;
      revision_id?: string;
      reason: string;
      rejected_fields?: string[] | null;
    };

export type NotifyDependencies = {
  config?: EmailConfig;
  sender?: EmailSender;
  proof_key?: string | undefined;
};

function build_decision_email(
  event: DecisionEvent,
  product_name: string | null,
  product_slug: string | null,
  app_url: string | undefined,
) {
  switch (event.kind) {
    case "published":
    case "revision_approved":
      return build_approval_email({
        kind: event.kind,
        product_name,
        product_slug,
        app_url,
      });
    case "rejected":
    case "revision_rejected":
      return build_rejection_email({
        kind: event.kind,
        product_id: event.product_id,
        product_name,
        reason: event.reason,
        rejected_fields: event.rejected_fields,
        app_url,
      });
  }
}

/**
 * Karar bildirimi (T-020 / T-021): durum geçişi veritabanına yazıldıktan sonra çağrılır;
 * hatası geçişi geri almaz, yalnız kaydedilir. E-posta adresleri yalnızca sunucu kanıtıyla
 * `get_product_notification_recipients` RPC'sinden okunur ve istemciye hiç dönmez.
 */
export async function notify_decision(
  event: DecisionEvent,
  deps: NotifyDependencies = {},
): Promise<void> {
  if (!event.product_id || !event.actor_id) {
    console.warn("[review] decision_notify_missing_context:", event.kind, event.product_id);
    return;
  }

  const key =
    "proof_key" in deps ? deps.proof_key : optionalServerEnv().MARKETPLACE_APPROVAL_PROOF_KEY;
  if (!is_usable_approval_proof_key(key)) {
    console.warn("[review] decision_notify_proof_key_missing:", event.kind, event.product_id);
    return;
  }

  const proof = build_recipients_proof(
    { user_id: event.actor_id, product_id: event.product_id },
    key,
  );
  const supabase = await createClient();
  const recipients_result = await call_get_product_notification_recipients(
    supabase,
    event.product_id,
    proof,
  );
  if (!recipients_result.ok) {
    console.error(
      "[review] decision_notify_recipients_failed:",
      event.kind,
      event.product_id,
      recipients_result.error.message,
    );
    return;
  }
  if (recipients_result.recipients.length === 0) {
    console.info("[review] decision_notify_no_recipients:", event.kind, event.product_id);
    return;
  }

  let product_name = event.product_name ?? null;
  let product_slug =
    event.kind === "published" || event.kind === "revision_approved"
      ? (event.product_slug ?? null)
      : null;
  const needs_slug = event.kind === "published" || event.kind === "revision_approved";
  if (!product_name || (needs_slug && !product_slug)) {
    const meta = await get_product_notification_meta(event.product_id);
    if (meta) {
      product_name = product_name ?? meta.name;
      product_slug = product_slug ?? meta.slug;
    }
  }

  const config = deps.config ?? get_email_config();
  const sender = deps.sender ?? create_email_sender(config);
  const content = build_decision_email(event, product_name, product_slug, config.app_url);

  await Promise.allSettled(
    recipients_result.recipients.map((recipient) =>
      sender.send({
        to: recipient.email,
        subject: content.subject,
        text: content.text,
      }),
    ),
  );
}
