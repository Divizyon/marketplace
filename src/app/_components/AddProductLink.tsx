import { Plus } from "lucide-react";
import Link from "next/link";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import styles from "./AppSidebar.module.css";
import { isSignedIn } from "./session";

/**
 * Kenar çubuğunun altındaki "Ürün ekle" (yalnız katılımcı). Ziyaretçiye ve ürün eklemeyen Program
 * Ekibi'ne hiçbir şey çizilmez. Çubuk daraltılınca yalnız artı ikonu kalır (CSS).
 * Oturum okuduğu için <Suspense> içinde kullanılır; beklerken hiçbir şey çizilmez.
 */
export async function AddProductLink() {
  if (!(await isSignedIn()) || (await canViewProgramPanel())) return null;
  return (
    <Link
      href="/products/new"
      aria-label="Ürün ekle"
      title="Ürün ekle"
      className={buttonClass({ variant: "primary", className: styles.add_product })}
    >
      <Plus size={18} strokeWidth={2.5} aria-hidden />
      <span>Ürün ekle</span>
    </Link>
  );
}
