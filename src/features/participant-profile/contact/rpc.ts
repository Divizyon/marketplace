import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { createClient } from "@/lib/supabase/server";
import { insertProfileSettings, updateProfileSettings } from "../rpc";
import { CONTACT_RECIPIENT_PROOF_HEADER } from "./proof";

type ServerClient = Awaited<ReturnType<typeof createClient>>;
type DbResult<T> = { data: T; error: PostgrestError | null };

export type ContactRequestRow = {
  id: string;
  sender_name: string;
  sender_email: string;
  message: string;
  created_at: string;
};

export type ContactBlockRow = {
  blocked_email: string;
  created_at: string;
};

export type ContactNotificationRecipient = {
  email: string;
  name: string | null;
  surname: string | null;
};

function marketplace(supabase: ServerClient) {
  return supabase.schema("marketplace");
}

/** Ziyaretçinin iletişim isteğini `marketplace.send_contact_request` RPC'si ile kaydeder. */
export async function callSendContactRequest(
  supabase: ServerClient,
  input: {
    recipient_id: string;
    sender_name: string;
    sender_email: string;
    message: string;
  },
): Promise<{ error: PostgrestError | null }> {
  const { error } = await marketplace(supabase).rpc("send_contact_request", {
    p_recipient_id: input.recipient_id,
    p_sender_name: input.sender_name,
    p_sender_email: input.sender_email,
    p_message: input.message,
  });
  return { error };
}

/**
 * Sunucu kanıtıyla alıcının e-postasını okur (`divizyon-veri` PR #294).
 * `database.types.ts` henüz #294 ile güncellenmediği için yalnız bu RPC çağrısı dar tipli sarmalanır.
 */
export async function callGetContactNotificationRecipient(
  supabase: ServerClient,
  input: { recipient_id: string; sender_email: string; proof: string },
): Promise<DbResult<ContactNotificationRecipient | null>> {
  const mp = marketplace(supabase) as unknown as {
    rpc: (
      fn: "get_contact_notification_recipient",
      args: { p_recipient_id: string; p_sender_email: string },
    ) => {
      setHeader: (name: string, value: string) => Promise<{
        data: ContactNotificationRecipient[] | null;
        error: PostgrestError | null;
      }>;
    };
  };

  const { data, error } = await mp
    .rpc("get_contact_notification_recipient", {
      p_recipient_id: input.recipient_id,
      p_sender_email: input.sender_email,
    })
    .setHeader(CONTACT_RECIPIENT_PROOF_HEADER, input.proof);

  if (error) return { data: null, error };
  const row = Array.isArray(data) ? (data[0] ?? null) : null;
  return { data: row, error: null };
}

/** Kullanıcının `accepts_contact_requests` ayarını günceller; satır yoksa oluşturur. */
export async function saveContactRequestsEnabled(
  supabase: ServerClient,
  user_id: string,
  enabled: boolean,
): Promise<{ error: PostgrestError | null }> {
  const patch = { accepts_contact_requests: enabled };
  const updated = await updateProfileSettings(supabase, user_id, patch);
  if (updated.error) return { error: updated.error };
  if (updated.data.length > 0) return { error: null };
  return insertProfileSettings(supabase, user_id, patch);
}

/** Oturum sahibine gelen iletişim istekleri (RLS: yalnız alıcı, yeni → eski). */
export async function listContactRequests(
  supabase: ServerClient,
  recipient_id: string,
): Promise<DbResult<ContactRequestRow[]>> {
  const { data, error } = await marketplace(supabase)
    .from("contact_requests")
    .select("id, sender_name, sender_email, message, created_at")
    .eq("recipient_id", recipient_id)
    .order("created_at", { ascending: false });
  return { data: data ?? [], error };
}

/** Oturum sahibinin engellediği adresler (RLS: yalnız sahibi). */
export async function listContactBlocks(
  supabase: ServerClient,
  recipient_id: string,
): Promise<DbResult<ContactBlockRow[]>> {
  const { data, error } = await marketplace(supabase)
    .from("contact_blocks")
    .select("blocked_email, created_at")
    .eq("recipient_id", recipient_id)
    .order("created_at", { ascending: false });
  return { data: data ?? [], error };
}

export async function insertContactBlock(
  supabase: ServerClient,
  recipient_id: string,
  blocked_email: string,
): Promise<{ error: PostgrestError | null }> {
  const { error } = await marketplace(supabase)
    .from("contact_blocks")
    .insert({ recipient_id, blocked_email });
  return { error };
}

export async function deleteContactBlock(
  supabase: ServerClient,
  recipient_id: string,
  blocked_email: string,
): Promise<{ error: PostgrestError | null }> {
  const { error } = await marketplace(supabase)
    .from("contact_blocks")
    .delete()
    .eq("recipient_id", recipient_id)
    .eq("blocked_email", blocked_email);
  return { error };
}
