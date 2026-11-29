import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/features/auth/components/UserMenu";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Divizyon Marketplace", template: "%s · Divizyon Marketplace" },
  description: "021 x Divizyon ürün vitrini",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>
        <header className="site-header">
          <nav className="container">
            <Link href="/">
              <strong>Marketplace</strong>
            </Link>
            <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
              <Link href="/products">Ürünlerim</Link>
              {/* Oturum okuyan kısım Suspense içinde: sayfanın geri kalanı beklemez. */}
              <Suspense fallback={<span className="muted">…</span>}>
                <UserMenu />
              </Suspense>
            </div>
          </nav>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
