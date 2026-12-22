"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/shared/result";
import { WELCOME_COOKIE } from "./account";
import { parseSignInInput, safeRedirectPath } from "./schemas";

/**
 * YAZMA KALIBI (server action):
 *  1) (korumalı işlemse) lib/auth ile oturum + yetki
 *  2) gelen veriyi sunucuda doğrula
 *  3) işlemi yap
 *  4) yönlendir ya da FormState döndür
 */
export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseSignInInput(formData);
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Hangi alanın yanlış olduğu söylenmez (hesabın varlığı sızdırılmaz).
    return { error: "E-posta veya şifre hatalı." };
  }

  // Giriş sonrası ilk sayfada bir kez "Hoş geldin" (istemci okuyup siler; içerik yalnız "1").
  (await cookies()).set(WELCOME_COOKIE, "1", {
    maxAge: 30,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  const next = formData.get("next");
  // Belirli bir sayfadan gelinmediyse Program Ekibi doğrudan inceleme paneline düşer.
  if (!next && (await canViewProgramPanel())) redirect("/review");
  redirect(safeRedirectPath(next));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
