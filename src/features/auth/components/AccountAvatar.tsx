import { connection } from "next/server";
import type { ReactNode } from "react";
import { getSessionUser } from "@/lib/auth/session";
import { MemberAvatar } from "@/shared/participant-profile/MemberPreview";
import { getAccount } from "../queries";
import styles from "./ProfileMenu.module.css";

/**
 * Mobil sekme çubuğundaki "Hesap" ikonu: girişte kişinin fotoğrafı ya da robotu, girişsizde `fallback` (ikon).
 * Oturum okuduğu için <Suspense> içinde kullanılır.
 */
export async function AccountAvatar({ fallback }: { fallback: ReactNode }) {
  await connection();
  const user = await getSessionUser();
  if (!user) return fallback;
  const { photo_url } = await getAccount(user.id);
  return <MemberAvatar src={photo_url} user_id={user.id} className={styles.tab_avatar} />;
}
