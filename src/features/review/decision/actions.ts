"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import {
  canDecideMarketplaceProducts,
  isProductMember,
  requireProgramTeam,
} from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { optionalServerEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseProducts } from "@/shared/cache/tags";
import { checkLink } from "@/shared/link-check/link-check";
import { CHECKED_LINK_TYPES } from "@/shared/link-check/types";
import { parseVideoUrl } from "@/shared/product-rules/links";
import { acceptsVideoAsLink } from "@/shared/units/units";
import { notify_decision, type DecisionEvent } from "./notify";
import { is_usable_approval_proof_key } from "@/shared/proof/proof";
import { build_approval_proof, type ApprovalProofLinkType, VIDEO_PROOF_LINK_TYPE } from "./proof";
import {
  get_publish_candidate,
  get_revision_candidate,
  type CandidateLink,
  type CandidateVideo,
} from "./queries";
import {
  call_approve_product_revision,
  call_publish_product,
  call_reject_product,
  call_reject_product_revision,
  type DecisionResult,
} from "./rpc";
import { parse_approval_input, parse_rejection_input } from "./schemas";
import { DECISION_FIELDS, DECISION_MESSAGES as M, type DecisionState } from "./types";

/**
 * "Yayımla" (T-020 · ilk yayın). Sıra:
 *  1) oturum + Program Ekibi yetkisi (lib/auth)
 *  2) girdi: ürün kimliği, beklenen sürüm metni (DB'den geldiği gibi), partner onay kutusu
 *  3) imza anahtarı yoksa onay kapalı: RPC çağrılmaz
 *  4) aday DB'den okunur; durum `pending_review` ve sürüm formdakiyle AYNI METİN olmalı
 *  5) Canlı Demo / App Store / Play Store bağlantıları bu istekte yeniden kontrol edilir (B-15);
 *     hiç bağlantı yoksa Yeni Medya ve Animasyon'da tanıtım videosu kontrol edilir (T-157);
 *     geçen yoksa RPC çağrılmaz. Kayıtlı eski sonuç ve gönderim kanıtı kullanılmaz
 *  6) ilk geçen bağlantı imzalanır, `publish_product` yalnız bu çağrıya eklenen başlıkla çağrılır
 *  7) yeni sürüm dönerse bildirim yanıttan sonra (`after`) tetiklenir
 */
export async function publish_product(
  product_id: string,
  updated_at: string,
  _state: DecisionState,
  partner_approved: boolean,
): Promise<DecisionState> {
  const user = await requireUser();
  await requireProgramTeam();
  if (!(await canDecideMarketplaceProducts())) return { error: M.forbidden };

  const input = parse_approval_input(product_id, updated_at, partner_approved);
  if (!input.ok) return input.state;

  const key = optionalServerEnv().MARKETPLACE_APPROVAL_PROOF_KEY;
  if (!is_usable_approval_proof_key(key)) return approval_unavailable(input.data.id);

  const candidate = await get_publish_candidate(input.data.id);
  if (!candidate.ok) return { error: candidate.error };
  if (candidate.data.kind === "not_found") return { error: M.notFound };
  const product = candidate.data;
  if (product.status !== "pending_review" || product.updated_at !== input.data.updated_at) {
    return stale(input.data.id);
  }
  if (await isProductMember(input.data.id)) return own_team(input.data.id);

  const verified = await find_verified_link(product.links, product.video);
  if (!verified) return { error: M.noWorkingLink };

  const proof = build_approval_proof(
    {
      operation: "publish_product",
      user_id: user.id,
      product_id: input.data.id,
      product_version: product.updated_at,
      link_type: verified.link_type,
      url: verified.url,
    },
    key,
  );
  const supabase = await createClient();
  const result = await call_publish_product(
    supabase,
    {
      p_product_id: input.data.id,
      p_updated_at: product.updated_at,
      p_partner_approved: input.data.partner_approved,
    },
    proof,
  );
  return finish_approval(result, input.data.id, {
    kind: "published",
    product_id: input.data.id,
    actor_id: user.id,
    product_name: product.name ?? null,
    product_slug: product.slug ?? null,
  });
}

/**
 * "Güncellemeyi onayla" (T-020 · revizyon). Yayımla ile aynı sıra; beklenen sürüm revizyonun
 * sürüm metnidir, kanıtta ayrıca ürünün onay öncesi sürümü imzalanır. Mevcut yayın tarihi DB'de
 * korunur.
 */
export async function approve_product_revision(
  revision_id: string,
  updated_at: string,
  _state: DecisionState,
  partner_approved: boolean,
): Promise<DecisionState> {
  const user = await requireUser();
  await requireProgramTeam();
  if (!(await canDecideMarketplaceProducts())) return { error: M.forbidden };

  const input = parse_approval_input(revision_id, updated_at, partner_approved);
  if (!input.ok) return input.state;

  const key = optionalServerEnv().MARKETPLACE_APPROVAL_PROOF_KEY;
  if (!is_usable_approval_proof_key(key)) return approval_unavailable(input.data.id);

  const candidate = await get_revision_candidate(input.data.id);
  if (!candidate.ok) return { error: candidate.error };
  if (candidate.data.kind === "not_found") return { error: M.notFound };
  const revision = candidate.data;
  if (
    revision.revision_status !== "pending" ||
    revision.product_status !== "published" ||
    revision.revision_updated_at !== input.data.updated_at
  ) {
    return stale(revision.product_id);
  }
  if (await isProductMember(revision.product_id)) return own_team(revision.product_id);

  // TODO(T-008/T-009): bağlantılar revizyona girince revizyonun önerdiği son bağlantı kontrol edilir.
  const verified = await find_verified_link(revision.links, revision.video);
  if (!verified) return { error: M.noWorkingLink };

  const proof = build_approval_proof(
    {
      operation: "approve_product_revision",
      user_id: user.id,
      product_id: revision.product_id,
      product_version: revision.product_updated_at,
      revision_id: input.data.id,
      revision_version: revision.revision_updated_at,
      link_type: verified.link_type,
      url: verified.url,
    },
    key,
  );
  const supabase = await createClient();
  const result = await call_approve_product_revision(
    supabase,
    {
      p_revision_id: input.data.id,
      p_updated_at: revision.revision_updated_at,
      p_partner_approved: input.data.partner_approved,
    },
    proof,
  );
  return finish_approval(result, revision.product_id, {
    kind: "revision_approved",
    product_id: revision.product_id,
    actor_id: user.id,
    product_name: revision.product_name ?? null,
    product_slug: revision.product_slug ?? null,
    revision_id: input.data.id,
  });
}

export type RejectionPayload = { reason: string; rejected_fields?: string[] | null };

/**
 * "Geri çevir" (T-021 · başvuru). Ürün taslağa döner; gerekçe ve işaretli alanlar taslakta
 * tutulur, karar veren ve zaman `activity_log`'a yazılır. Kanıt başlığı yok.
 */
export async function reject_product(
  product_id: string,
  updated_at: string,
  _state: DecisionState,
  payload: RejectionPayload,
): Promise<DecisionState> {
  const user = await requireUser();
  await requireProgramTeam();
  if (!(await canDecideMarketplaceProducts())) return { error: M.forbidden };

  const input = parse_rejection_input(
    product_id,
    updated_at,
    payload?.reason,
    payload?.rejected_fields,
  );
  if (!input.ok) return input.state;
  if (await isProductMember(input.data.id)) return own_team(input.data.id);

  const supabase = await createClient();
  const result = await call_reject_product(supabase, {
    p_product_id: input.data.id,
    p_updated_at: input.data.updated_at,
    p_reason: input.data.reason,
    p_rejected_fields: input.data.rejected_fields,
  });
  return finish_rejection(result, input.data.id, "reject_product", {
    kind: "rejected",
    product_id: input.data.id,
    actor_id: user.id,
    reason: input.data.reason,
    rejected_fields: input.data.rejected_fields,
  });
}

/**
 * "Güncellemeyi geri çevir" (T-021 · revizyon). Revizyon `rejected` olur; yayındaki sürüm
 * korunur. Ürün kimliği formdan alınmaz; yenilenecek sayfa için DB'den okunur.
 */
export async function reject_product_revision(
  revision_id: string,
  updated_at: string,
  _state: DecisionState,
  payload: RejectionPayload,
): Promise<DecisionState> {
  const user = await requireUser();
  await requireProgramTeam();
  if (!(await canDecideMarketplaceProducts())) return { error: M.forbidden };

  const input = parse_rejection_input(
    revision_id,
    updated_at,
    payload?.reason,
    payload?.rejected_fields,
  );
  if (!input.ok) return input.state;

  // Ürün kimliği RPC'den önce okunur: kendi ekibi ön kontrolü ve yenilenecek sayfa için.
  const candidate = await get_revision_candidate(input.data.id);
  const product_id =
    candidate.ok && candidate.data.kind === "found" ? candidate.data.product_id : null;
  const product_name =
    candidate.ok && candidate.data.kind === "found" ? (candidate.data.product_name ?? null) : null;
  if (product_id && (await isProductMember(product_id))) return own_team(product_id);

  const supabase = await createClient();
  const result = await call_reject_product_revision(supabase, {
    p_revision_id: input.data.id,
    p_updated_at: input.data.updated_at,
    p_reason: input.data.reason,
    p_rejected_fields: input.data.rejected_fields,
  });
  return finish_rejection(result, product_id, "reject_product_revision", {
    kind: "revision_rejected",
    product_id: product_id ?? "",
    actor_id: user.id,
    product_name,
    revision_id: input.data.id,
    reason: input.data.reason,
    rejected_fields: input.data.rejected_fields,
  });
}

/**
 * Kontrol edilen türlerdeki kayıtlı bağlantıları B-15 ile yeniden kontrol eder. Adresler DB'den
 * gelir. İlk geçen bağlantı CHECKED_LINK_TYPES sırasıyla seçilir; hiçbiri geçmezse `null`.
 */
async function find_verified_link(
  links: CandidateLink[],
  video: CandidateVideo,
): Promise<{ link_type: ApprovalProofLinkType; url: string } | null> {
  const checked = CHECKED_LINK_TYPES.flatMap((link_type) =>
    links
      .filter((link) => link.link_type === link_type)
      .map((link) => ({ link_type, url: link.url })),
  );
  if (checked.length > 0) {
    const statuses = await Promise.all(checked.map((link) => checkLink(link.link_type, link.url)));
    return checked.find((_, i) => statuses[i] === "ok") ?? null;
  }
  // T-157: demo/mağaza bağlantısı hiç yoksa Yeni Medya ve Animasyon'da tanıtım videosu (DB
  // `product_video_only_link`); aynı kurallarla kontrol edilir (mağaza istisnası yok).
  const { unit, video_url } = video;
  if (!acceptsVideoAsLink(unit) || !video_url || parseVideoUrl(video_url) === null) return null;
  return (await checkLink("live_demo", video_url)) === "ok"
    ? { link_type: VIDEO_PROOF_LINK_TYPE, url: video_url }
    : null;
}

function finish_approval(
  result: DecisionResult,
  product_id: string,
  event: DecisionEvent,
): DecisionState {
  if (!result.ok) {
    switch (result.kind) {
      case "conflict":
        return stale(product_id);
      case "own_team_product":
        return own_team(product_id);
      case "unauthenticated":
        return { error: M.unauthenticated };
      case "invalid_parameter":
        return { fieldErrors: { [DECISION_FIELDS.partnerApproved]: M.partnerApprovalRequired } };
      case "not_publishable":
        log(`${event.kind} (23514)`, result.error);
        return { error: M.notPublishable };
      case "rpc":
        log(event.kind, result.error);
        return { error: M.approveFailed };
    }
  }
  return succeed(result.updated_at, product_id, event);
}

function finish_rejection(
  result: DecisionResult,
  product_id: string | null,
  where: string,
  event: DecisionEvent,
): DecisionState {
  if (!result.ok) {
    switch (result.kind) {
      case "conflict":
        if (product_id) revalidate(product_id);
        return { error: M.stale, stale: true };
      case "own_team_product":
        if (product_id) revalidate(product_id);
        return { error: M.ownTeamProduct };
      case "unauthenticated":
        return { error: M.unauthenticated };
      case "invalid_parameter":
        return { error: M.rejectInvalid };
      case "not_publishable":
      case "rpc":
        log(where, result.error);
        return { error: M.rejectFailed };
    }
  }
  return succeed(result.updated_at, product_id, event);
}

/** Bildirim yalnızca yeni sürüm döndüğünde, yanıttan sonra; hatası geçişi geri almaz. */
function succeed(
  updated_at: string,
  product_id: string | null,
  event: DecisionEvent,
): DecisionState {
  if (product_id) revalidate(product_id);
  if (event.kind === "published" || event.kind === "revision_approved") {
    expireShowcaseProducts({
      id: event.product_id,
      slug: event.product_slug,
      includeCollections: true,
    });
  }
  after(async () => {
    try {
      await notify_decision(event);
    } catch (error) {
      console.error("[review] decision · bildirim:", (error as Error)?.message ?? error);
    }
  });
  return { success: true, updated_at };
}

function approval_unavailable(id: string): DecisionState {
  // Anahtarın kendisi ya da uzunluğu loga yazılmaz.
  console.warn("[review] approval_proof_key_missing:", id);
  return { error: M.approvalUnavailable };
}

/**
 * Kendi ekibinin ürünü (PO 10 Ara): RPC'ye gidilmez ya da RPC 42501 + 'own_team_product' döndü.
 * Sayfa yenilenir; yenilenen önizlemede düğmeler pasif görünür.
 */
function own_team(product_id: string): DecisionState {
  revalidate(product_id);
  return { error: M.ownTeamProduct };
}

/** Başvuru artık incelemeye açık değil: güncel durumla yenilenir, kullanıcıya bildirilir. */
function stale(product_id: string): DecisionState {
  revalidate(product_id);
  return { error: M.stale, stale: true };
}

function revalidate(product_id: string) {
  revalidatePath("/(program)/review", "layout");
  revalidatePath("/");
  revalidatePath("/showcase/[slug]", "page");
  revalidatePath(`/products/${product_id}`);
}

function log(where: string, error: PostgrestError | null) {
  console.error(`[review] decision · ${where}:`, error?.message ?? "bilinmeyen hata");
}
