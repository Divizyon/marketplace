import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductTeam } from "@/features/product-submission/components/ProductTeam";
import { getProductTeam } from "@/features/product-submission/team-queries";
import { isProductMember, PRODUCT_MEMBERSHIP_REQUIRED } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

export const metadata: Metadata = { title: "Ürün ekibi" };

type Params = { params: Promise<{ id: string }> };

/** Ürün ekibi (US-1.3.1). Korumalı sayfa kalıbı: (team)/products/page.tsx. */
export default function ProductTeamPage({ params }: Params) {
  return (
    <section className="stack">
      <h1>Ürün ekibi</h1>
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
        <Content params={params} />
      </Suspense>
    </section>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  const user = await requireUser(`/products/${id}/team`);
  // Ürün ekibindeki herkes görüntüler (AC-1.7.1-02); ekipte olmayan durdurulur.
  if (!(await isProductMember(id))) {
    return <ErrorMessage message={PRODUCT_MEMBERSHIP_REQUIRED} />;
  }

  const result = await getProductTeam(id, user.id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.kind === "not_found") notFound();
  return <ProductTeam team={result.data.team} />;
}
