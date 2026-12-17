import { canDecideMarketplaceProducts, can_edit_team_identity } from "@/lib/auth/permissions";
import { TeamLogo } from "@/shared/team/TeamLogo";
import { Breadcrumb } from "@/shared/ui/Breadcrumb";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import { remove_team_content, save_team_identity } from "../actions";
import { list_team_activity } from "../queries";
import type { TeamIdentity, TeamIdentityField } from "../types";
import { RemoveContentDialog } from "./RemoveContentDialog";
import { TeamActivityLog } from "./TeamActivityLog";
import { TeamIdentityForm } from "./TeamIdentityForm";
import styles from "./TeamIdentityPanel.module.css";

const NO_ACCESS = "Bu ekibin sayfasını yalnız aktif ekip üyeleri ve Program Ekibi yönetebilir.";

/**
 * Ekip kimliği ekranı (T-119 · US-7.3.2). Düzenleyebilen kişi formu görür: aktif ekipte üyeler,
 * programdan ayrılmış ekipte Program Ekibi. Program Ekibi aktif ekipte içeriği görür ve kaldırır,
 * düzenlemez. Oturum sayfada denetlenmiştir; kayıt ve kaldırma yetkiyi ayrıca denetler.
 */
export async function TeamIdentityPanel({ team }: { team: TeamIdentity }) {
  const can_edit = await can_edit_team_identity(team.id);
  const can_remove = !can_edit && (await canDecideMarketplaceProducts());
  if (!can_edit && !can_remove) return <ErrorMessage message={NO_ACCESS} />;

  const activity = await list_team_activity(team.id);
  const filled = (["logo", "cover", "story"] as const).filter((field): field is TeamIdentityField =>
    Boolean(team[field]),
  );
  const public_href = team.public_slug ? `/teams/${team.public_slug}` : null;

  return (
    <>
      <Breadcrumb items={[{ label: "Ürünlerim", href: "/products" }, { label: team.name }]} />
      {can_edit ? (
        <TeamIdentityForm
          team={team}
          action={save_team_identity.bind(null, team.id)}
          public_href={public_href}
        />
      ) : (
        <section aria-labelledby="team-content-title" className={layout.stack}>
          <h2 id="team-content-title">Ekip içeriği</h2>
          <p className={layout.muted}>
            Aktif ekibin içeriğini üyeleri düzenler. Uygunsuz içeriği kaldırabilirsiniz.
          </p>
          <TeamLogo name={team.name} url={team.logo?.url ?? null} />
          {team.cover?.url ? (
            // İmzalı adres kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={team.cover.url} alt="Kapak görseli" className={styles.cover} />
          ) : null}
          {team.story ? <p className={styles.story}>{team.story}</p> : null}
          {filled.length > 0 ? (
            <RemoveContentDialog
              team_name={team.name}
              fields={filled}
              action={remove_team_content.bind(null, team.id)}
            />
          ) : (
            <p className={layout.muted}>Ekip henüz logo, kapak ya da hikâye eklemedi.</p>
          )}
        </section>
      )}
      <TeamActivityLog result={activity} />
    </>
  );
}
