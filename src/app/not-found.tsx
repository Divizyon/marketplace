import Link from "next/link";

export default function NotFound() {
  return (
    <section className="stack">
      <h1>Sayfa bulunamadı</h1>
      <Link href="/">Vitrine dön</Link>
    </section>
  );
}
