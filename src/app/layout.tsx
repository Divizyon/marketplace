import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { THEME_SCRIPT } from "@/shared/ui/theme";
import { SiteFooter } from "./_components/SiteFooter";
import { SiteHeader } from "./_components/SiteHeader";
import styles from "./layout.module.css";
import "./globals.css";

// Türkçe karakterler için latin-ext şart (DESIGN.md · Tipografi).
const manrope = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Divizyon Marketplace", template: "%s · Divizyon Marketplace" },
  description: "021 x Divizyon ürün vitrini",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme sunucuda yoktur, boyamadan önce istemcide eklenir (DESIGN.md · Tema).
    <html lang="tr" className={manrope.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className={styles.body}>
        <SiteHeader />
        <main className={styles.main}>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
