import { Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { buttonClass } from "@/shared/ui/Button";

/**
 * Kenar çubuğundaki "Ürün ekle": yalnız giriş yapmış kişiye görünür (ziyaretçi Atölye'ye
 * giremez). Oturum okuduğu için <Suspense> içinde kullanılır; beklerken hiçbir şey çizilmez.
 */
export async function AddProductLink() {
  // Oturum belirteci süresi Date.now() ile kontrol edilir; istek zamanına ertele (ön üretimi bloklamasın).
  await connection();
  const user = await getSessionUser();
  if (!user) return null;
  return (
    <Link href="/products/new" className={buttonClass({ variant: "primary", full: true })}>
      <Plus size={18} strokeWidth={2.5} aria-hidden />
      Ürün ekle
    </Link>
  );
}
