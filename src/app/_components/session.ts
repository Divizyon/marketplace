import { connection } from "next/server";
import { cache, type ReactNode } from "react";
import { getSessionUser } from "@/lib/auth/session";

/**
 * İstekteki oturum açık mı? Kenar çubuğu, "Ürün ekle", vitrin rafları ve kaydet düğmesi aynı
 * isteğin içinde bu tek sonucu paylaşır (`cache`); oturum için ayrıca istek atılmaz.
 * Cookie okuduğu ve istek zamanına ertelendiği için yalnız <Suspense> sınırı içinde çağrılır;
 * dışında çağrılırsa sayfanın statik kabuğu dinamikleşir.
 */
export const isSignedIn = cache(async (): Promise<boolean> => {
  // Oturum belirteci süresi Date.now() ile kontrol edilir; istek zamanına ertele (ön üretimi bloklamasın).
  await connection();
  return (await getSessionUser()) !== null;
});

/** Çocuklarını yalnız giriş yapmış kişiye çizer. <Suspense> içinde kullanılır. */
export async function SignedInOnly({ children }: { children: ReactNode }) {
  return (await isSignedIn()) ? children : null;
}
