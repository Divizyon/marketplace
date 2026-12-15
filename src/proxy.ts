import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Statik dosyalar, görseller ve Service Worker betiği hariç tüm isteklerde çalışır (sw.js
  // yönlendirilirse tarayıcının güncelleme kontrolü sessizce başarısız olur).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
