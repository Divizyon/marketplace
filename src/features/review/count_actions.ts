"use server";

import { canViewProgramPanel } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { waiting_counts } from "./review_counts";

/**
 * Karar bekleyen iki sayı (kuyruk, yorumlar); panelde bölüm değiştikçe okunur. Öteki sayılar ortak
 * veritabanını yormamak için yalnız layout'ta okunur. Yetki yoksa `null`: arka plan isteği
 * kullanıcıyı giriş ekranına atmaz.
 */
export async function read_waiting_counts() {
  if (!(await getSessionUser()) || !(await canViewProgramPanel())) return null;
  const { queue, comments } = waiting_counts();
  const [queue_count, comment_count] = await Promise.all([queue, comments]);
  return { queue: queue_count, comments: comment_count };
}
