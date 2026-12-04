"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/shared/result";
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

  redirect(safeRedirectPath(formData.get("next")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
