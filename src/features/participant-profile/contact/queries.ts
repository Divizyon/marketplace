import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import {
  listContactBlocks,
  listContactRequests,
  type ContactBlockRow,
  type ContactRequestRow,
} from "./rpc";

export const CONTACT_INBOX_ERROR =
  "Gelen iletişim istekleri şu an yüklenemedi. Sayfayı yenileyip tekrar dene.";

export type ContactInboxData = {
  requests: ContactRequestRow[];
  blocks: ContactBlockRow[];
};

/**
 * Katılımcının kendi gelen iletişim istekleri ve engellediği adresler (T-115 · AC-7.2.3-04).
 * Sorgular kullanıcının oturumuyla yapılır; RLS yalnız alıcıya açar (Program Ekibi göremez).
 */
export async function getContactInbox(user_id: string): Promise<Result<ContactInboxData>> {
  const supabase = await createClient();
  const [requestsRes, blocksRes] = await Promise.all([
    listContactRequests(supabase, user_id),
    listContactBlocks(supabase, user_id),
  ]);

  if (requestsRes.error) {
    console.error("[participant-profile] contact_requests:", requestsRes.error.message);
    return fail(CONTACT_INBOX_ERROR);
  }
  if (blocksRes.error) {
    console.error("[participant-profile] contact_blocks:", blocksRes.error.message);
    return fail(CONTACT_INBOX_ERROR);
  }

  return ok({
    requests: requestsRes.data,
    blocks: blocksRes.data,
  });
}
