import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { PersonalListView } from "@/features/showcase/components/PersonalShelves";

export const metadata: Metadata = { title: "Son baktıkların" };

/**
 * Son baktıkların: kişinin bu tarayıcıda açtığı son ürünler (personal-store). Yalnız girişte
 * (T-153, PO kararı 18 Ara); girişsiz ziyaretçi /login'e yönlendirilir. Liste tarayıcıda durur.
 */
export default function RecentPage() {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <h1>Son baktıkların</h1>
        <p className={page.lead}>Son açtığın ürünler, en yenisi başta.</p>
      </header>
      <Suspense fallback={null}>
        <List />
      </Suspense>
    </section>
  );
}

async function List() {
  await requireUser("/recent");
  return <PersonalListView list="recent" />;
}
