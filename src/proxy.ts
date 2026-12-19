import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { applyUnitSelection } from "@/shared/units/proxy";

export async function proxy(request: NextRequest) {
  // Birim seçimi (T-145): adresteki `?birim=` çereze yazılır, `?birim=tumu` ikisini de temizler.
  return applyUnitSelection(request, await updateSession(request));
}

export const config = {
  // Statik dosyalar, görseller ve Service Worker betiği hariç tüm isteklerde çalışır (sw.js
  // yönlendirilirse tarayıcının güncelleme kontrolü sessizce başarısız olur).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
