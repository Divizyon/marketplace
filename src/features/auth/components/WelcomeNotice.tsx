import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { firstNameOf, WELCOME_COOKIE } from "../account";
import { getAccount } from "../queries";
import { WelcomeToast } from "./WelcomeToast";

/**
 * Giriş bildirimi: karşılama çerezi yoksa ya da oturum açık değilse hiçbir şey çizilmez, sorgu
 * yapılmaz. Çerez ve oturum okuduğu için <Suspense> içinde kullanılır.
 */
export async function WelcomeNotice() {
  await connection();
  if (!(await cookies()).has(WELCOME_COOKIE)) return null;
  const user = await getSessionUser();
  if (!user) return null;
  return <WelcomeToast first_name={firstNameOf((await getAccount(user.id)).name)} />;
}
