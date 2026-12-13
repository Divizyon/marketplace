import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestMembersSection } from "@/features/review/past-products/guest-members/components/GuestMembersSection";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Hesapsız ekip üyeleri" };

async function GuestMembersLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GuestMembersSection product_id={id} />;
}

/** İnce sayfa: yalnızca metadata, başlık ve <Suspense> sınırı (T-090). */
export default function ProductGuestMembersPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <section className={ui.stack_loose}>
      <h1>Hesapsız ekip üyeleri</h1>
      <Suspense fallback={<LoadingBlock label="Hesapsız ekip üyeleri yükleniyor…" />}>
        <GuestMembersLoader params={params} />
      </Suspense>
    </section>
  );
}
