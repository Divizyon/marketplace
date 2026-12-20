import "server-only";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import {
  PROFILE_SHORT_CODE_PATTERN,
  profileShortLinkPath,
  normalizeProfileShortCode,
} from "./paths";

export const PROFILE_SHORT_LINK_ERROR = "Kısa bağlantı şu an çözülemiyor.";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `/p/<kod>` kısa bağlantısını `marketplace.public_profiles` üzerinden çözer (T-116 · AC-7.2.4-03).
 * Profil sayfası olmayan kişi (vitrine açık ürünü yok), pasif hesap (`ortak.users.is_active = false`) ve
 * geçersiz/bilinmeyen kod için `ok(null)` döner (route 404 verir).
 */
export async function resolveProfileShortCode(rawCode: string): Promise<Result<string | null>> {
  const code = normalizeProfileShortCode(rawCode);
  if (!PROFILE_SHORT_CODE_PATTERN.test(code)) return ok(null);

  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_profiles")
    .select("user_id")
    .eq("short_code", code)
    .maybeSingle();

  if (error) {
    console.error("[participant-profile] resolveProfileShortCode:", error.code, error.message);
    return fail(PROFILE_SHORT_LINK_ERROR);
  }
  return ok(data?.user_id ?? null);
}

/** Açık profilin `short_code` değerini okur (yalnız profil sahibine kısa bağlantı kopyalamak için). */
export async function getPublicProfileShortCode(userId: string): Promise<string | null> {
  if (!UUID_PATTERN.test(userId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("public_profiles")
    .select("short_code")
    .eq("user_id", userId.toLowerCase())
    .maybeSingle();

  if (error) {
    console.error("[participant-profile] getPublicProfileShortCode:", error.code, error.message);
    return null;
  }
  return data?.short_code ?? null;
}

/**
 * QR kodu ve kısa bağlantı için site kök adresini çözer. Önce istek başlıklarına (`x-forwarded-host`,
 * `host`) bakar, yoksa `requestUrl` veya `APP_URL`, son çare `https://marketplace.divizyon.dev`.
 */
export async function resolveSiteOrigin(requestUrl?: string): Promise<string> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) {
      const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
      return `${proto}://${host}`;
    }
  } catch {
    // Test ortamı veya request headers dışı çağrı: aşağıdaki yedeklere düşer.
  }

  if (requestUrl) {
    try {
      return new URL(requestUrl).origin;
    } catch {
      // Geçersiz URL: yedeklere düş.
    }
  }

  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (appUrl && (appUrl.startsWith("https://") || appUrl.startsWith("http://"))) {
    return appUrl;
  }

  return "https://marketplace.divizyon.dev";
}

export function buildProfileShortUrl(origin: string, shortCode: string): string {
  return `${origin.replace(/\/+$/, "")}${profileShortLinkPath(shortCode)}`;
}
