import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestMembersSection } from "@/features/review/past-products/guest-members/components/GuestMembersSection";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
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
      <ReviewPageHeader
        title="Hesapsız ekip üyeleri"
        description="Platformda hesabı olmayan ekip üyelerini ekle ve sırala. Adları vitrinde düz metin olarak görünür."
      />
      <Suspense fallback={<LoadingBlock label="Hesapsız ekip üyeleri yükleniyor…" />}>
        <GuestMembersLoader params={params} />
      </Suspense>
    </section>
  );
}
