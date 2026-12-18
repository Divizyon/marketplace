import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { PersonalListView } from "@/features/showcase/components/PersonalShelves";

export const metadata: Metadata = { title: "Kaydettiklerin" };

/**
 * Kaydettiklerin: kişinin bu tarayıcıda kaydettiği ürünler (personal-store). Yalnız girişte
 * (T-153, PO kararı 18 Ara); girişsiz ziyaretçi /login'e yönlendirilir. Liste tarayıcıda durur.
 */
export default function SavedPage() {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <h1>Kaydettiklerin</h1>
        <p className={page.lead}>Kaydettiğin ürünler bu tarayıcıda durur.</p>
      </header>
      <Suspense fallback={null}>
        <List />
      </Suspense>
    </section>
  );
}

async function List() {
  await requireUser("/saved");
  return <PersonalListView list="saved" />;
}
