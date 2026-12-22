import { connection } from "next/server";
import { cache, type ReactNode } from "react";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";

/**
 * İstekteki oturum açık mı? Kenar çubuğu, "Ürün ekle", vitrin rafları ve kaydet düğmesi aynı
 * isteğin içinde bu tek sonucu paylaşır (`cache`); oturum için ayrıca istek atılmaz.
 * Cookie okuduğu ve istek zamanına ertelendiği için yalnız <Suspense> sınırı içinde çağrılır;
 * dışında çağrılırsa sayfanın statik kabuğu dinamikleşir.
 */
export async function isSignedIn(): Promise<boolean> {
  return (await session_user()) !== null;
}

/** İstekteki oturum kullanıcısı ya da `null`; kurallar `isSignedIn` ile aynı. */
export const session_user = cache(async () => {
  // Oturum belirteci süresi Date.now() ile kontrol edilir; istek zamanına ertele (ön üretimi bloklamasın).
  await connection();
  return getSessionUser();
});

/** Program Ekibi mi? Kabuk parçaları aynı istekte tek yetki sorgusunu paylaşır; yalnız görünürlük. */
export const is_program_viewer = cache(canViewProgramPanel);

/** Çocuklarını yalnız giriş yapmış kişiye çizer. <Suspense> içinde kullanılır. */
export async function SignedInOnly({ children }: { children: ReactNode }) {
  return (await isSignedIn()) ? children : null;
}
