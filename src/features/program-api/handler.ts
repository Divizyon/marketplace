import "server-only";
import { after } from "next/server";
import { optionalServerEnv } from "@/lib/env";
import {
  InvalidKeyError,
  rpc_data_source,
  type Authorization,
  type ProgramApiDataSource,
} from "./data-source";
import { notify_server_error } from "./notify";

/** Sınır SQL'de uygulanır (`api_authorize_request`); burada yalnızca mesaj için. */
export const RATE_LIMIT_PER_MINUTE = 60;
const HEADERS = { "Cache-Control": "no-store" } as const;

export type ApiContext = { token: string; data: ProgramApiDataSource };
export type ApiResult = { status: number; body: unknown; headers?: Record<string, string> };

export function json(status: number, body: unknown, headers?: Record<string, string>): ApiResult {
  return { status, body, headers };
}

export function error_body(code: string, message: string) {
  return { error: { code, message } };
}

function bearer_token(header: string | null): string | null {
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i);
  return match ? match[1] : null;
}

const UNAUTHORIZED = error_body("unauthorized", "Geçerli bir API anahtarı gerekli.");
const SERVER_ERROR = error_body("server_error", "Sunucu hatası.");

/**
 * Her v1 isteğinin ortak akışı (T-082 · US-5.1.4):
 * Bearer → `authorize_request` (anahtar fail-closed; kayıt ve sayaç aynı işlemde, sayaç
 * fail-open) → uç nokta → `finish_request` ile durum kodu. Anahtar RPC'lere düz gider, hash'i DB
 * hesaplar; anahtar hiçbir loga yazılmaz. Başarısız anahtar denemeleri DB'ye değil sunucu loguna
 * yazılır. Okuma RPC'si anahtarı reddederse (`28000`) 401 döner. 500 Slack bildirimi üretir.
 * Yanıt gövdesine iç hata metni yazılmaz.
 */
export async function handle_program_api(
  request: Request,
  path: string,
  run: (ctx: ApiContext) => Promise<ApiResult>,
  data: ProgramApiDataSource = rpc_data_source,
): Promise<Response> {
  const endpoint = `${request.method} ${path}`;
  let token: string | null = null;
  let request_id: number | null = null;
  let log_error: string | null = null;

  const result = await (async (): Promise<ApiResult> => {
    token = bearer_token(request.headers.get("authorization"));
    if (!token) {
      console.error("[program-api] unauthorized:", endpoint, "missing_token");
      return json(401, UNAUTHORIZED);
    }

    let auth: Authorization;
    try {
      auth = await data.authorize_request(token, { path, method: request.method });
    } catch (error) {
      log_error = (error as Error).message;
      return json(500, SERVER_ERROR);
    }
    if (auth.outcome === "unauthorized") {
      console.error("[program-api] unauthorized:", endpoint, "invalid_key");
      return json(401, UNAUTHORIZED);
    }
    if (auth.outcome === "limited") {
      // Kayıt RPC'de 429 olarak yazıldı; finish_request gerekmez.
      return json(
        429,
        error_body("rate_limited", `İstek sınırı aşıldı (dakikada ${RATE_LIMIT_PER_MINUTE}).`),
        { "Retry-After": String(auth.retry_after) },
      );
    }
    request_id = auth.request_id;
    if (auth.rate_limit_error) log_error = `rate_limit_unavailable: ${auth.rate_limit_error}`;

    try {
      return await run({ token, data });
    } catch (error) {
      if (error instanceof InvalidKeyError) {
        console.error("[program-api] unauthorized:", endpoint, "revoked_key");
        return json(401, UNAUTHORIZED);
      }
      log_error = (error as Error).message;
      return json(500, SERVER_ERROR);
    }
  })();

  const finished = { token, request_id, status: result.status, error: log_error };
  after(async () => {
    if (finished.token && finished.request_id !== null) {
      try {
        await data.finish_request(finished.token, {
          request_id: finished.request_id,
          status: finished.status,
          error: finished.error,
        });
      } catch (error) {
        console.error("[program-api] request_log_failed:", endpoint, (error as Error).message);
      }
    }
    if (finished.status >= 500) {
      console.error("[program-api] server_error:", endpoint, finished.error);
      await notify_server_error(endpoint, optionalServerEnv().PROGRAM_API_SLACK_WEBHOOK_URL);
    }
  });

  return Response.json(result.body, {
    status: result.status,
    headers: { ...HEADERS, ...result.headers },
  });
}
