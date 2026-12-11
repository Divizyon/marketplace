import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MaturityHistorySourceRow, ProductPage, ProductSourceRow } from "./types";

/**
 * Program İzleme API'sinin tek veri erişim noktası. Route'lar ve mapper RPC adlarını bilmez.
 *
 * İstek Program İzleme'den gelir, Supabase oturumu yoktur: istemci publishable key ile anon
 * çalışır. Veri `marketplace` şemasındaki SECURITY DEFINER RPC'lerden okunur; her RPC düz anahtarı
 * alır, SHA-256 hash'ini DB'de hesaplayıp doğrular (ADR v8 §4.2). Hash sızsa da tek başına erişim
 * vermez. Anahtar hiçbir loga ve hata mesajına yazılmaz. Secret key kullanılmaz.
 * RPC'ler divizyon-veri'de henüz yok: imzalar ve SQL taslakları PR CU-z8r3feb5ef'te.
 * TODO: RPC'ler birleşince `npm run db:types` ile üretilen tiplere geç; `UntypedRpc` kalkar.
 */
export type ProgramApiDataSource = {
  /**
   * Tek giriş kapısı: anahtarı doğrular; geçerliyse aynı işlemde istek kaydını yazar ve istek
   * sayacını artırır. Geçersiz anahtarda DB'ye hiçbir şey yazılmaz. Hata fırlatabilir.
   */
  authorize_request(
    token: string,
    request: { path: string; method: string },
  ): Promise<Authorization>;
  /** Yanıt sonrası durum kodunu ve hatayı kayda işler; RPC anahtarı yeniden doğrular. */
  finish_request(
    token: string,
    entry: { request_id: number; status: number; error: string | null },
  ): Promise<void>;
  list_products(
    token: string,
    query: { since: string | null; limit: number; offset: number },
  ): Promise<ProductPage>;
  get_product(token: string, product_id: string): Promise<ProductSourceRow | null>;
  list_maturity_history(token: string, product_id: string): Promise<MaturityHistorySourceRow[]>;
};

export type Authorization =
  | { outcome: "unauthorized" }
  /** rate_limit_error: sayaç yazılamadı, istek yine de geçti (fail-open). */
  | { outcome: "allowed"; request_id: number; rate_limit_error: string | null }
  | { outcome: "limited"; request_id: number; retry_after: number };

/** RPC yanıtı beklenen biçimde değilse istek geçmez (fail-closed). */
export function to_authorization(data: unknown): Authorization {
  const d = (data ?? {}) as Record<string, unknown>;
  if (d.outcome === "unauthorized") return { outcome: "unauthorized" };
  if (typeof d.request_id === "number") {
    if (d.outcome === "allowed") {
      const rate_limit_error = typeof d.rate_limit_error === "string" ? d.rate_limit_error : null;
      return { outcome: "allowed", request_id: d.request_id, rate_limit_error };
    }
    if (d.outcome === "limited" && typeof d.retry_after === "number" && d.retry_after > 0) {
      return { outcome: "limited", request_id: d.request_id, retry_after: d.retry_after };
    }
  }
  throw new Error("api_authorize_request: unexpected response");
}

/** Okuma RPC'si anahtarı reddetti (`28000`): anahtar yetkilendirmeden sonra iptal edilmiş olabilir. */
export class InvalidKeyError extends Error {}

type RpcResult = { data: unknown; error: { message: string; code?: string } | null };
type UntypedRpc = { rpc(fn: string, args: Record<string, unknown>): PromiseLike<RpcResult> };

async function call(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const supabase = await createClient();
  // Üretilmiş tiplerde bu RPC'ler henüz yok (bkz. yukarıdaki TODO).
  const db = supabase.schema("marketplace") as unknown as UntypedRpc;
  const { data, error } = await db.rpc(fn, args);
  if (error?.code === "28000") throw new InvalidKeyError(fn);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

export const rpc_data_source: ProgramApiDataSource = {
  async authorize_request(token, { path, method }) {
    return to_authorization(
      await call("api_authorize_request", { p_token: token, p_path: path, p_method: method }),
    );
  },
  async finish_request(token, { request_id, status, error }) {
    await call("api_finish_request", {
      p_token: token,
      p_request_id: request_id,
      p_status: status,
      p_error: error,
    });
  },
  async list_products(token, { since, limit, offset }) {
    const data = (await call("api_list_products", {
      p_token: token,
      p_since: since,
      p_limit: limit,
      p_offset: offset,
    })) as ProductPage | null;
    return { total: data?.total ?? 0, rows: data?.rows ?? [] };
  },
  async get_product(token, product_id) {
    const data = await call("api_get_product", {
      p_token: token,
      p_product_id: product_id,
    });
    return (data as ProductSourceRow | null) ?? null;
  },
  async list_maturity_history(token, product_id) {
    const data = await call("api_list_maturity_history", {
      p_token: token,
      p_product_id: product_id,
    });
    return (data as MaturityHistorySourceRow[] | null) ?? [];
  },
};
