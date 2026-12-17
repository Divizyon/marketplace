"use server";

import { revalidatePath } from "next/cache";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/shared/result";
import { participantProfilePath, PROFILE_SETTINGS_PATH } from "../paths";
import { verifyTurnstileToken, type BotVerifier } from "./bot-verify";
import { notifyContactRecipient, type ContactNotifyEvent } from "./notify";
import {
  callSendContactRequest,
  deleteContactBlock,
  insertContactBlock,
  saveContactRequestsEnabled,
} from "./rpc";
import {
  parseBlockEmailForm,
  parseContactEnabledForm,
  parseContactRequestForm,
} from "./schemas";

export type ContactRequestFormState = FormState & {
  sent?: boolean;
};

export type ContactEnabledState = FormState & {
  accepts_contact_requests?: boolean;
};

export type ContactBlockState = FormState & {
  email?: string;
  blocked?: boolean;
};

export type SendContactRequestDeps = {
  verify_bot?: BotVerifier;
  notify?: (event: ContactNotifyEvent) => Promise<void>;
};

const GENERIC_SEND_ERROR = "İstek şu anda gönderilemedi. Lütfen biraz sonra tekrar dene.";

function mapSendContactError(error: PostgrestError): string {
  const hint = (error.hint ?? "").trim();
  if (error.code === "22023") {
    if (hint === "sender_name_length") return "Ad 1 ile 100 karakter arasında olmalı.";
    if (hint === "sender_email_format") return "Geçerli bir e-posta adresi gir.";
    if (hint === "message_length") return "Mesaj 1 ile 1.000 karakter arasında olmalı.";
  }
  if (error.code === "P0002" || hint === "contact_closed") {
    return "Şu anda istek gönderilemiyor.";
  }
  if (error.code === "54000") {
    if (hint === "recipient_daily_limit") {
      return "Bu katılımcıya 24 saat içinde yalnızca bir istek gönderebilirsin.";
    }
    if (hint === "sender_hourly_limit") {
      return "Bir saatte en fazla 5 iletişim isteği gönderebilirsin.";
    }
    if (hint === "try_later") {
      return "Şu anda istek gönderilemiyor, daha sonra tekrar dene.";
    }
  }
  return GENERIC_SEND_ERROR;
}

/**
 * Ziyaretçi iletişim isteği gönderimi (T-115 · AC-7.2.3-02/03).
 * 1. Girdiyi çalışma anında doğrular.
 * 2. Cloudflare Turnstile bot doğrulamasını `send_contact_request` öncesinde yapar; geçmezse RPC
 *    hiç çağrılmaz.
 * 3. `marketplace.send_contact_request` RPC'sini çağırır (sınırlar ve engelleme DB'dedir).
 * 4. DB başarılıysa `try/catch` içinde alıcıya e-posta gönderir; e-posta hatası yanıtı etkilemez.
 * 5. Alıcının e-posta adresi hiçbir zaman yanıta girmez.
 */
export async function submitContactRequest(
  formData: FormData,
  deps: SendContactRequestDeps = {},
): Promise<ContactRequestFormState> {
  const parsed = parseContactRequestForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  const verifyBot = deps.verify_bot ?? verifyTurnstileToken;
  const botResult = await verifyBot(parsed.data.turnstile_token);
  if (!botResult.ok) return { error: botResult.error };

  const supabase = await createClient();
  const { error } = await callSendContactRequest(supabase, {
    recipient_id: parsed.data.recipient_id,
    sender_name: parsed.data.sender_name,
    sender_email: parsed.data.sender_email,
    message: parsed.data.message,
  });

  if (error) {
    return { error: mapSendContactError(error) };
  }

  const notify = deps.notify ?? notifyContactRecipient;
  try {
    await notify({
      recipient_id: parsed.data.recipient_id,
      sender_name: parsed.data.sender_name,
      sender_email: parsed.data.sender_email,
      message: parsed.data.message,
    });
  } catch (notifyError) {
    console.error(
      "[participant-profile] contact_notify_failed:",
      notifyError instanceof Error ? notifyError.message : "unknown",
    );
  }

  return { success: true, sent: true };
}

export async function sendContactRequestAction(
  _prev: ContactRequestFormState,
  formData: FormData,
): Promise<ContactRequestFormState> {
  return submitContactRequest(formData);
}

/** "İletişim isteği alabilirim" ayarı (T-115 · AC-7.2.3-01). */
export async function setContactRequestsEnabledAction(
  _prev: ContactEnabledState,
  formData: FormData,
): Promise<ContactEnabledState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseContactEnabledForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await saveContactRequestsEnabled(supabase, user.id, parsed.data);
  if (error) {
    console.error("[participant-profile] saveContactRequestsEnabled:", error.message);
    return {
      error: "İletişim isteği ayarı kaydedilemedi. Lütfen tekrar dene.",
      accepts_contact_requests: parsed.data,
    };
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  revalidatePath(participantProfilePath(user.id));
  return { success: true, accepts_contact_requests: parsed.data };
}

/** Gönderen e-posta adresini engeller (T-115 · AC-7.2.3-04). */
export async function blockContactSenderAction(
  _prev: ContactBlockState,
  formData: FormData,
): Promise<ContactBlockState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseBlockEmailForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await insertContactBlock(supabase, user.id, parsed.data);
  if (error && error.code !== "23505") {
    console.error("[participant-profile] insertContactBlock:", error.message);
    return { error: "Gönderen engellenemedi. Lütfen tekrar dene.", email: parsed.data };
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  return { success: true, email: parsed.data, blocked: true };
}

/** Engellenen gönderen adresinin engelini kaldırır (T-115 · AC-7.2.3-04). */
export async function unblockContactSenderAction(
  _prev: ContactBlockState,
  formData: FormData,
): Promise<ContactBlockState> {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const parsed = parseBlockEmailForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await deleteContactBlock(supabase, user.id, parsed.data);
  if (error) {
    console.error("[participant-profile] deleteContactBlock:", error.message);
    return { error: "Engel kaldırılamadı. Lütfen tekrar dene.", email: parsed.data };
  }

  revalidatePath(PROFILE_SETTINGS_PATH);
  return { success: true, email: parsed.data, blocked: false };
}
