import { Plus } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import { isSignedIn } from "./session";

/**
 * Kenar çubuğundaki "Ürün ekle": yalnız giriş yapmış kişiye görünür (ziyaretçi Atölye'ye
 * giremez). Oturum okuduğu için <Suspense> içinde kullanılır; beklerken hiçbir şey çizilmez.
 */
export async function AddProductLink() {
  if (!(await isSignedIn())) return null;
  return (
    <Link href="/products/new" className={buttonClass({ variant: "primary", full: true })}>
      <Plus size={18} strokeWidth={2.5} aria-hidden />
      Ürün ekle
    </Link>
  );
}
