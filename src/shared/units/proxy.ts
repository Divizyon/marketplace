import { NextResponse, type NextRequest } from "next/server";
import { UNIT_ALL, UNIT_COOKIE, UNIT_COOKIE_MAX_AGE, UNIT_PARAM, isUnitCode } from "./units";

const COOKIE_OPTIONS = {
  path: "/",
  maxAge: UNIT_COOKIE_MAX_AGE,
  sameSite: "lax",
  // İstemci menüsü seçimi çerezden okur; çerez gizli değildir.
  httpOnly: false,
} as const;

/**
 * Birim seçimini çereze yazar (T-145). Adreste geçerli `?birim=` varsa çerez o olur.
 * `?birim=tumu` çerezi siler ve parametresiz adrese yönlendirir (Tümü ikisini de temizler).
 * Oturum yanıtının çerezleri yönlendirmeye taşınır. Bozuk değere dokunulmaz.
 */
export function applyUnitSelection(request: NextRequest, response: NextResponse): NextResponse {
  const value = request.nextUrl.searchParams.get(UNIT_PARAM);
  if (value === null || response.headers.has("location")) return response;
  if (value === UNIT_ALL) {
    const url = request.nextUrl.clone();
    url.searchParams.delete(UNIT_PARAM);
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.cookies.set(UNIT_COOKIE, "", { ...COOKIE_OPTIONS, maxAge: 0 });
    return redirect;
  }
  if (isUnitCode(value) && request.cookies.get(UNIT_COOKIE)?.value !== value) {
    response.cookies.set(UNIT_COOKIE, value, COOKIE_OPTIONS);
  }
  return response;
}
