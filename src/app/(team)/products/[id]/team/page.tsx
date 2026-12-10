import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { ProductTeam } from "@/features/product-submission/components/ProductTeam";
import { getProductTeam } from "@/features/product-submission/team-queries";
import { isProductMember, PRODUCT_MEMBERSHIP_REQUIRED } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";

const TITLE = "Ürün ekibi";

type Params = { params: Promise<{ id: string }> };

// generateMetadata ile Content aynı istekte aynı sonucu paylaşır; sorgular bir kez çalışır.
const loadUser = cache(requireUser);
const loadMembership = cache(isProductMember);
const loadTeam = cache(getProductTeam);

/**
 * Ürün bulunamazsa notFound() başlık gönderilmeden burada da çağrılır; yoksa 404'te sekme başlığı
 * "Ürün ekibi" kalır (T-005 · TS-F1.1-051). Kontrol sırası Content ile aynıdır.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const user = await loadUser(`/products/${id}/team`);
  if (!(await loadMembership(id))) return { title: TITLE };
  const result = await loadTeam(id, user.id);
  if (result.ok && result.data.kind === "not_found") notFound();
  return { title: TITLE };
}

/** Ürün ekibi (US-1.3.1). Korumalı sayfa kalıbı: (team)/products/page.tsx. */
export default function ProductTeamPage({ params }: Params) {
  return (
    <section className={layout.stack_loose}>
      <h1>{TITLE}</h1>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content params={params} />
      </Suspense>
    </section>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  const user = await loadUser(`/products/${id}/team`);
  // Ürün ekibindeki herkes görüntüler (AC-1.7.1-02); ekipte olmayan durdurulur.
  if (!(await loadMembership(id))) {
    return <ErrorMessage message={PRODUCT_MEMBERSHIP_REQUIRED} />;
  }

  const result = await loadTeam(id, user.id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.kind === "not_found") notFound();
  return <ProductTeam team={result.data.team} />;
}
