import type { Metadata } from "next";
import { Suspense } from "react";
import { canCreateProduct } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { MyProducts } from "@/features/product-submission/components/MyProducts";
import { MyTeamLinks } from "@/features/team-identity/components/MyTeamLinks";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import layout from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Ürünlerim" };

/**
 * KORUMALI SAYFA KALIBI — iki katman:
 *  1) proxy.ts: oturum yoksa /login'e yönlendirir (ilk savunma)
 *  2) Sayfa içinde lib/auth tekrar kontrol eder (asıl güvenlik; proxy'ye tek başına güvenilmez)
 */
export default function MyProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <section className={layout.stack_loose}>
      <h1>Ürünlerim</h1>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await requireUser("/products");
  // AC-1.1.1-09: "Yeni Ürün Oluştur" yalnızca oluşturma yetkisi olana görünür (karar lib/auth'ta).
  const canCreate = await canCreateProduct();
  return (
    <>
      <MyTeamLinks user_id={user.id} />
      <MyProducts userId={user.id} searchParams={searchParams} canCreate={canCreate} />
    </>
  );
}
