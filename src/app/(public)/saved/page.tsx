import type { Metadata } from "next";
import page from "@/features/showcase/components/CatalogPage.module.css";
import { PersonalListView } from "@/features/showcase/components/PersonalShelves";

export const metadata: Metadata = { title: "Kaydettiklerin" };

/** Kaydettiklerin: ziyaretçinin bu tarayıcıda kaydettiği ürünler (personal-store). Oturumsuz. */
export default function SavedPage() {
  return (
    <section className={page.page}>
      <header className={page.header}>
        <h1>Kaydettiklerin</h1>
        <p className={page.lead}>Kaydettiğin ürünler bu tarayıcıda durur, hesap gerekmez.</p>
      </header>
      <PersonalListView list="saved" />
    </section>
  );
}
