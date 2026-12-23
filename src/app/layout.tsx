import type { Metadata, Viewport } from "next";
import { Gabarito, Manrope } from "next/font/google";
import { CircleUserRound } from "lucide-react";
import { Suspense } from "react";
import { AccountAvatar } from "@/features/auth/components/AccountAvatar";
import { UserMenu } from "@/features/auth/components/UserMenu";
import { WelcomeNotice } from "@/features/auth/components/WelcomeNotice";
import { hasPublicProfile } from "@/features/participant-profile/queries";
import { SIDEBAR_SCRIPT } from "@/shared/ui/sidebar";
import { THEME_SCRIPT } from "@/shared/ui/theme";
import { AppSidebar } from "./_components/AppSidebar";
import { ENTRANCE_SCRIPT } from "./_components/entrance";
import { Konami } from "./_components/Konami";
import { PendingWorkDot, WorkTag } from "./_components/PendingWork";
import { SmoothScroll } from "./_components/SmoothScroll";
import { TabBar } from "./_components/TabBar";
import { TopBar } from "./_components/TopBar";
import styles from "./layout.module.css";
import "./globals.css";

// Tab ile gezinme sitede kapalı (ürün sahibi kararı, 18 Ara 2026; DESIGN.md · Erişilebilirlik).
const NO_TAB_SCRIPT = `document.addEventListener("keydown",function(e){if(e.key==="Tab")e.preventDefault()},true)`;

// Türkçe karakterler için latin-ext şart (DESIGN.md · Tipografi).
const manrope = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});
const gabarito = Gabarito({
  subsets: ["latin", "latin-ext"],
  variable: "--font-gabarito",
  display: "swap",
});

// Mobil "Hesap" sekmesinin girişsiz ve yüklenirken görünen ikonu (TabBar'daki ikonla aynı ölçü).
const ACCOUNT_ICON = <CircleUserRound size={22} strokeWidth={1.8} aria-hidden />;

export const metadata: Metadata = {
  title: { default: "Divizyon Marketplace", template: "%s · Divizyon Marketplace" },
  description: "Divizyon ürün vitrini",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8f9" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme sunucuda yoktur, boyamadan önce istemcide eklenir (DESIGN.md · Tema).
    // data-scroll-behavior: sayfa değişince Next yumuşak kaydırmayı kapatır, yeni sayfa en üstten açılır.
    <html
      lang="tr"
      className={`${manrope.variable} ${gabarito.variable}`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: NO_TAB_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: ENTRANCE_SCRIPT }} />
      </head>
      <body className={styles.body}>
        <div className={styles.shell}>
          <AppSidebar />
          <div className={styles.column}>
            <TopBar />
            <main id="icerik" className={styles.main}>
              {children}
            </main>
          </div>
        </div>
        <Suspense fallback={null}>
          <TabBar
            accountIcon={
              <>
                <Suspense fallback={ACCOUNT_ICON}>
                  <AccountAvatar fallback={ACCOUNT_ICON} />
                </Suspense>
                <Suspense fallback={null}>
                  <PendingWorkDot />
                </Suspense>
              </>
            }
            account={
              <Suspense fallback={null}>
                <UserMenu
                  variant="sheet"
                  hasPublicProfile={hasPublicProfile}
                  productsTag={
                    <Suspense fallback={null}>
                      <WorkTag kind="team" />
                    </Suspense>
                  }
                  reviewTag={
                    <Suspense fallback={null}>
                      <WorkTag kind="program" />
                    </Suspense>
                  }
                />
              </Suspense>
            }
          />
        </Suspense>
        <Suspense fallback={null}>
          <WelcomeNotice />
        </Suspense>
        <Konami />
        <SmoothScroll />
      </body>
    </html>
  );
}
