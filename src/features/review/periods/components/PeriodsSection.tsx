import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { createPeriodAction } from "../actions";
import { listReviewPeriods } from "../queries";
import { CreatePeriodForm } from "./CreatePeriodForm";
import { PeriodTable } from "./PeriodTable";

/**
 * Dönem tanımlama (T-093 · US-6.3.2). Yalnız Program Ekibi; yetki sunucuda denetlenir, veritabanı
 * fonksiyonları da ayrıca denetler. Sayfada <Suspense> içinde kullanılır.
 */
export async function PeriodsSection() {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const result = await listReviewPeriods();

  return (
    <div className={ui.stack_loose}>
      <section className={ui.stack} aria-labelledby="new-period-title">
        <h2 id="new-period-title">Yeni dönem</h2>
        <CreatePeriodForm action={createPeriodAction} />
      </section>

      <section className={ui.stack} aria-labelledby="periods-title">
        <h2 id="periods-title">Tanımlı dönemler</h2>
        {!result.ok ? (
          <div className={ui.stack}>
            <ErrorMessage message={result.error} />
            <div className={ui.row}>
              <Link href="/review/periods" className={buttonClass({ variant: "secondary" })}>
                Tekrar dene
              </Link>
            </div>
          </div>
        ) : result.data.length === 0 ? (
          <p className={ui.muted}>Henüz dönem yok. İlk dönemi yukarıdaki formla ekle.</p>
        ) : (
          <PeriodTable periods={result.data} />
        )}
      </section>
    </div>
  );
}
