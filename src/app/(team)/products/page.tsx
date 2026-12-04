import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { MyProducts } from "@/features/product-submission/components/MyProducts";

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
    <section className="stack">
      <h1>Ürünlerim</h1>
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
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
  return <MyProducts userId={user.id} searchParams={searchParams} />;
}
