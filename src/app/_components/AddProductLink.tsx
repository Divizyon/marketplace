import { Plus } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/shared/ui/Button";
import { is_program_viewer, isSignedIn } from "./session";

/**
 * Üst çubukta ve kenar çubuğunda "Ürün ekle" (yalnız katılımcı). Ziyaretçiye ve ürün eklemeyen Program
 * Ekibi'ne hiçbir şey çizilmez.
 * Oturum okuduğu için <Suspense> içinde kullanılır; beklerken hiçbir şey çizilmez.
 */
export async function AddProductLink({ className }: { className?: string } = {}) {
  if (!(await isSignedIn()) || (await is_program_viewer())) return null;
  return (
    <Link
      href="/products/new"
      aria-label="Ürün ekle"
      title="Ürün ekle"
      className={buttonClass({ variant: "primary", className })}
    >
      <Plus size={18} strokeWidth={2.5} aria-hidden />
      <span>Ürün ekle</span>
    </Link>
  );
}
