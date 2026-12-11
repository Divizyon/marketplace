import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { optionalServerEnv } from "@/lib/env";
import { rpc_data_source, type ProgramApiDataSource } from "./data-source";
import { notify_server_error } from "./notify";

export const RATE_LIMIT_PER_MINUTE = 60;
const HEADERS = { "Cache-Control": "no-store" } as const;

export type ApiContext = { key_hash: string; data: ProgramApiDataSource };
export type ApiResult = { status: number; body: unknown; headers?: Record<string, string> };

export function json(status: number, body: unknown, headers?: Record<string, string>): ApiResult {
  return { status, body, headers };
}

export function error_body(code: string, message: string) {
  return { error: { code, message } };
}

/** Anahtar düz metin olarak saklanmaz ve karşılaştırılmaz; yalnızca SHA-256 hash'i gider. */
export function hash_key(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

function bearer_token(header: string | null): string | null {
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i);
  return match ? match[1] : null;
}

/**
 * Her v1 isteğinin ortak akışı (T-082 · US-5.1.4):
 * Bearer → anahtar doğrulama (fail-closed) → istek sınırı (fail-open) → uç nokta → kayıt.
 * 500 kaydedilir ve Slack bildirimi üretir. Yanıt gövdesine iç hata metni yazılmaz.
 */
export async function handle_program_api(
  request: Request,
  endpoint: string,
  run: (ctx: ApiContext) => Promise<ApiResult>,
  data: ProgramApiDataSource = rpc_data_source,
): Promise<Response> {
  let key_id: string | null = null;
  let log_error: string | null = null;

  const result = await (async (): Promise<ApiResult> => {
    const token = bearer_token(request.headers.get("authorization"));
    if (!token) return json(401, error_body("unauthorized", "Geçerli bir API anahtarı gerekli."));
    const key_hash = hash_key(token);

    try {
      key_id = await data.verify_key(key_hash);
    } catch (error) {
      log_error = (error as Error).message;
      return json(500, error_body("server_error", "Sunucu hatası."));
    }
    if (!key_id) return json(401, error_body("unauthorized", "Geçerli bir API anahtarı gerekli."));

    try {
      const retry_after = await data.hit_rate_limit(key_id, RATE_LIMIT_PER_MINUTE, 60);
      if (retry_after > 0) {
        return json(429, error_body("rate_limited", "İstek sınırı aşıldı (dakikada 60)."), {
          "Retry-After": String(retry_after),
        });
      }
    } catch (error) {
      // shortcut: sayaç erişilemezse istek geçer (fail-open, PO kararı 11 Ara); hata kaydedilir.
      log_error = `rate_limit_unavailable: ${(error as Error).message}`;
    }

    try {
      return await run({ key_hash, data });
    } catch (error) {
      log_error = (error as Error).message;
      return json(500, error_body("server_error", "Sunucu hatası."));
    }
  })();

  const entry = { key_id, endpoint, status: result.status, error: log_error };
  after(async () => {
    try {
      await data.log_request(entry);
    } catch (error) {
      console.error("[program-api] request_log_failed:", endpoint, (error as Error).message);
    }
    if (result.status >= 500) {
      console.error("[program-api] server_error:", endpoint, log_error);
      await notify_server_error(endpoint, optionalServerEnv().PROGRAM_API_SLACK_WEBHOOK_URL);
    }
  });

  return Response.json(result.body, {
    status: result.status,
    headers: { ...HEADERS, ...result.headers },
  });
}
