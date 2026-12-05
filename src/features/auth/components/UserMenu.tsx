import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";
import { signOut } from "../actions";

/** Oturum okuduğu için layout'ta <Suspense> içinde kullanılır. */
export async function UserMenu() {
  const user = await getSessionUser();

  if (!user) return <Link href="/login">Giriş yap</Link>;

  return (
    <form action={signOut} style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
      <span className="muted">{user.email}</span>
      <button type="submit">Çıkış yap</button>
    </form>
  );
}
