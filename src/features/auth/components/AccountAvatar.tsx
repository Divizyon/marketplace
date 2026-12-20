import { connection } from "next/server";
import type { ReactNode } from "react";
import { getSessionUser } from "@/lib/auth/session";
import { initialsOf } from "../account";
import { getAccountName } from "../queries";
import styles from "./ProfileMenu.module.css";

/**
 * Mobil sekme çubuğundaki "Hesap" ikonu: girişte adın baş harfleri, girişsizde `fallback` (ikon).
 * Oturum okuduğu için <Suspense> içinde kullanılır.
 */
export async function AccountAvatar({ fallback }: { fallback: ReactNode }) {
  await connection();
  const user = await getSessionUser();
  if (!user) return fallback;
  const name = await getAccountName(user.id);
  return (
    <span className={styles.tab_avatar} aria-hidden>
      {initialsOf(name, user.email)}
    </span>
  );
}
