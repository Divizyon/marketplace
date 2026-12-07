import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { requireProgramTeam } from "@/lib/auth/permissions";

export default function ReviewLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
      <ReviewPanel>{children}</ReviewPanel>
    </Suspense>
  );
}

async function ReviewPanel({ children }: { children: ReactNode }) {
  await requireProgramTeam();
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
