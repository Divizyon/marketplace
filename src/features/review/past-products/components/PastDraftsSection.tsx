import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { listPastProductDrafts } from "../queries";
import { PastDraftsTable } from "./PastDraftsTable";

/**
 * Geçmiş dönem ürün taslakları bölümü (T-086 · AC-6.1.1-04/06).
 * Yayımlanmamış taslaklar ayrı listede kalır; buradan incelemesiz yayımlanabilir veya silinebilir.
 */
export async function PastDraftsSection() {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const result = await listPastProductDrafts();

  return (
    <div className={ui.stack_loose}>
      <div className={ui.row}>
        <Link href="/review/past-products/new" className={buttonClass({ variant: "primary" })}>
          Geçmiş Dönem Ürünü Ekle
        </Link>
      </div>

      <section className={ui.stack} aria-labelledby="past-drafts-title">
        <h2 id="past-drafts-title">Geçmiş dönem taslakları</h2>
        {!result.ok ? (
          <div className={ui.stack}>
            <ErrorMessage message={result.error} />
            <div className={ui.row}>
              <Link href="/review/past-products" className={buttonClass({ variant: "secondary" })}>
                Tekrar dene
              </Link>
            </div>
          </div>
        ) : result.data.length === 0 ? (
          <p className={ui.muted}>
            Henüz geçmiş dönem taslağı yok. Yeni bir geçmiş dönem ürünü eklemek için yukarıdaki
            düğmeyi kullan.
          </p>
        ) : (
          <PastDraftsTable drafts={result.data} />
        )}
      </section>
    </div>
  );
}
