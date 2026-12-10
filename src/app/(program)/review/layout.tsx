import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

export default function ReviewLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
      <ReviewPanel>{children}</ReviewPanel>
    </Suspense>
  );
}

/**
 * Yetki lib/auth'ta (AC-2.1.1-01 · TS-F2.1-002). Girişsiz ziyaretçiyi isProgramTeam /login'e
 * yönlendirir. Program Ekibi olmayan kullanıcıya alt sayfalar render edilmeden erişim mesajı
 * gösterilir; yetki sorgusu hatası yetki reddi sayılmaz, hata olarak yükselir.
 */
async function ReviewPanel({ children }: { children: ReactNode }) {
  if (!(await isProgramTeam())) {
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }
  return (
    <>
      <nav aria-label="İnceleme paneli" style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
        <Link href="/review">İnceleme kuyruğu</Link>
        <Link href="/review/published">Yayındaki ürünler</Link>
      </nav>
      {children}
    </>
  );
}
