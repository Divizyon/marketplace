import type { Metadata } from "next";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { PersonalListView } from "@/features/showcase/components/PersonalShelves";

export const metadata: Metadata = { title: "Son baktıkların" };

/** Son baktıkların: ziyaretçinin bu tarayıcıda açtığı son ürünler (personal-store). Oturumsuz. */
export default function RecentPage() {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <h1>Son baktıkların</h1>
        <p className={page.lead}>Son açtığın ürünler, en yenisi başta.</p>
      </header>
      <PersonalListView list="recent" />
    </section>
  );
}
