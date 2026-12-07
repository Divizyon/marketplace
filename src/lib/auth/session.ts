import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Oturum fonksiyonları (Veri Erişim Katmanı).
 * lib/auth Tech Lead'e aittir (ADR v8 §4.2, AGENTS.md · Klasör yapısı); feature'lar kendi oturum kontrolünü yazmaz.
 *
 * Not: cookie okudukları için bunları çağıran bileşen <Suspense> içinde olmalıdır.
 */
export async function getSessionUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** Oturum yoksa /login'e yönlendirir; varsa kullanıcıyı döndürür. */
export async function requireUser(nextPath?: string) {
  const user = await getSessionUser();
  if (!user) {
    redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
  }
  return user;
}
