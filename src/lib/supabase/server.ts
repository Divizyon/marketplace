import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";

/**
 * Sunucuda (Server Component, Server Action, Route Handler) kullanılan Supabase istemcisi.
 * - Kullanıcının oturumuyla çalışır → RLS isteği yapan kullanıcıya göre uygulanır.
 * - Secret (service role) key KULLANILMAZ (ADR v8 §4.1).
 * - Her istekte yeniden oluşturulur; global değişkende saklanmaz.
 * - İstemci bileşenleri Supabase'e doğrudan yazmaz; bu yüzden tarayıcı istemcisi yoktur (AGENTS.md · Yasaklar).
 *
 * Marketplace tablolarına erişim:  supabase.schema("marketplace").from("products")
 */
export async function createClient() {
  // Oturum belirteci süresi Date.now() ile kontrol edilir; istek zamanına ertele (ön üretimi bloklamasın).
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Component içinden cookie yazılamaz; oturum yenilemesini proxy yapar.
          }
        },
      },
    },
  );
}

/**
 * Herkese açık, oturumsuz Supabase istemcisi (`"use cache"` fonksiyonları için).
 * - `cookies()` ve `connection()` çağırmaz; Next.js önbellek kapsamı içinde güvenle çalışır.
 * - Secret (service role) key KULLANILMAZ; yalnızca publishable key ile anon RLS çalışır.
 * - Yalnız herkese açık vitrin görünümleri ve sözlük tablolarını okumak için kullanılır.
 */
export function createPublicClient() {
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => [],
      },
    },
  );
}
