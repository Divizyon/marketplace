import { Suspense, type ReactNode } from "react";
import { countPendingComments } from "@/features/review/comments/rpc";
import { ReviewNav } from "@/features/review/components/ReviewNav";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import styles from "./layout.module.css";

export default function ReviewLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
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
  // Yorum onaylama izni yoksa ya da sayı okunamazsa `null`: sekme rozetsiz çizilir (T-154).
  const pendingComments = await countPendingComments();
  return (
    <div className={styles.panel}>
      <ReviewNav pendingComments={pendingComments} />
      {children}
    </div>
  );
}
