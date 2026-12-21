import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { applyUnitSelection } from "@/shared/units/proxy";

export async function proxy(request: NextRequest) {
  // Birim seçimi (T-145): adresteki `?birim=` çereze yazılır, `?birim=tumu` ikisini de temizler.
  return applyUnitSelection(request, await updateSession(request));
}

export const config = {
  // Statik dosyalar, görseller, Service Worker betiği (sw.js yönlendirilirse tarayıcının güncelleme
  // kontrolü sessizce başarısız olur), oturum ve birim seçimi gerektirmeyen herkese açık uç noktalar
  // (görüntülenme kaydı, seçki durumu, gömme, OG görseli, katılımcı kartları) ve prefetch istekleri
  // hariç tüm isteklerde çalışır.
  matcher: [
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|sw\\.js$|api/product-view|selections/[^/]+/state|embed/|.*opengraph-image|participants/[^/]+/(?:card|share-card)|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
