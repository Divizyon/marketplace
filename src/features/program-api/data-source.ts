import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MaturityHistorySourceRow, ProductPage, ProductSourceRow } from "./types";

/**
 * Program İzleme API'sinin tek veri erişim noktası. Route'lar ve mapper RPC adlarını bilmez.
 *
 * İstek Program İzleme'den gelir, Supabase oturumu yoktur: istemci publishable key ile anon
 * çalışır. Veri `marketplace` şemasındaki SECURITY DEFINER RPC'lerden okunur; her RPC anahtar
 * hash'ini kendi içinde doğrular (ADR v8 §4.2). Secret key kullanılmaz.
 * RPC'ler divizyon-veri'de henüz yok: imzalar ve SQL taslakları PR CU-z8r3feb5ef'te.
 * TODO: RPC'ler birleşince `npm run db:types` ile üretilen tiplere geç; `untyped_rpc` kalkar.
 */
export type ProgramApiDataSource = {
  /** Geçerli ve iptal edilmemiş anahtarın kimliği; yoksa null. Hata fırlatabilir. */
  verify_key(key_hash: string): Promise<string | null>;
  /** 0: izin var; >0: kaç saniye sonra tekrar denenebilir. */
  hit_rate_limit(key_id: string, limit: number, window_seconds: number): Promise<number>;
  log_request(entry: RequestLogEntry): Promise<void>;
  list_products(
    key_hash: string,
    query: { since: string | null; limit: number; offset: number },
  ): Promise<ProductPage>;
  get_product(key_hash: string, product_id: string): Promise<ProductSourceRow | null>;
  list_maturity_history(key_hash: string, product_id: string): Promise<MaturityHistorySourceRow[]>;
};

export type RequestLogEntry = {
  key_id: string | null;
  endpoint: string;
  status: number;
  error: string | null;
};

type RpcResult = { data: unknown; error: { message: string } | null };
type UntypedRpc = { rpc(fn: string, args: Record<string, unknown>): PromiseLike<RpcResult> };

async function call(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const supabase = await createClient();
  // Üretilmiş tiplerde bu RPC'ler henüz yok (bkz. yukarıdaki TODO).
  const db = supabase.schema("marketplace") as unknown as UntypedRpc;
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

export const rpc_data_source: ProgramApiDataSource = {
  async verify_key(key_hash) {
    return ((await call("api_verify_key", { p_key_hash: key_hash })) as string | null) ?? null;
  },
  async hit_rate_limit(key_id, limit, window_seconds) {
    const retry = await call("api_hit_rate_limit", {
      p_key_id: key_id,
      p_limit: limit,
      p_window_seconds: window_seconds,
    });
    return Number(retry) || 0;
  },
  async log_request(entry) {
    await call("api_log_request", {
      p_key_id: entry.key_id,
      p_endpoint: entry.endpoint,
      p_status: entry.status,
      p_error: entry.error,
    });
  },
  async list_products(key_hash, { since, limit, offset }) {
    const data = (await call("api_list_products", {
      p_key_hash: key_hash,
      p_since: since,
      p_limit: limit,
      p_offset: offset,
    })) as ProductPage | null;
    return { total: data?.total ?? 0, rows: data?.rows ?? [] };
  },
  async get_product(key_hash, product_id) {
    const data = await call("api_get_product", {
      p_key_hash: key_hash,
      p_product_id: product_id,
    });
    return (data as ProductSourceRow | null) ?? null;
  },
  async list_maturity_history(key_hash, product_id) {
    const data = await call("api_list_maturity_history", {
      p_key_hash: key_hash,
      p_product_id: product_id,
    });
    return (data as MaturityHistorySourceRow[] | null) ?? [];
  },
};
