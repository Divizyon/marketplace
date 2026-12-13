import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { createTeamAction } from "../actions";
import { listReviewTeams } from "../queries";
import { CreateTeamForm } from "./CreateTeamForm";
import { TeamTable } from "./TeamTable";

/**
 * Ekip tanımlama bölümü (T-089 · US-6.2.2). Yalnız Program Ekibi; yetki sunucuda denetlenir,
 * veritabanı fonksiyonları da ayrıca denetler. Sayfada <Suspense> içinde kullanılır.
 */
export async function TeamsSection() {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const result = await listReviewTeams();

  return (
    <div className={ui.stack_loose}>
      <section className={ui.stack} aria-labelledby="new-team-title">
        <h2 id="new-team-title">Yeni ekip</h2>
        <CreateTeamForm
          periods={result.ok ? result.data.periods : []}
          action={createTeamAction}
        />
      </section>

      <section className={ui.stack} aria-labelledby="teams-title">
        <h2 id="teams-title">Tanımlı ekipler</h2>
        {!result.ok ? (
          <div className={ui.stack}>
            <ErrorMessage message={result.error} />
            <div className={ui.row}>
              <Link href="/review/teams" className={buttonClass({ variant: "secondary" })}>
                Tekrar dene
              </Link>
            </div>
          </div>
        ) : result.data.teams.length === 0 ? (
          <p className={ui.muted}>Henüz ekip yok. İlk ekibi yukarıdaki formla ekle.</p>
        ) : (
          <TeamTable teams={result.data.teams} periods={result.data.periods} />
        )}
      </section>
    </div>
  );
}
