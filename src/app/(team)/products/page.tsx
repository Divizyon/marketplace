import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Ürünlerim" };

/**
 * KORUMALI SAYFA KALIBI — iki katman:
 *  1) proxy.ts: oturum yoksa /login'e yönlendirir (ilk savunma)
 *  2) Sayfa içinde lib/auth tekrar kontrol eder (asıl güvenlik; proxy'ye tek başına güvenilmez)
 *
 * TODO(product-submission): Ürünlerim listesi — US-1.1.3
 */
export default function MyProductsPage() {
  return (
    <section className="stack">
      <h1>Ürünlerim</h1>
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  await requireUser("/products");
  return <p className="muted">Ürün kaydı özelliği (Epic 1) burada geliştirilecek.</p>;
}
