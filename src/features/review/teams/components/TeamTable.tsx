import Link from "next/link";
import type { PeriodOption } from "@/shared/periods/types";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import { ShowMore } from "@/shared/ui/ShowMore";
import table from "@/shared/ui/table.module.css";
import { deleteTeamAction, updateTeamAction } from "../actions";
import type { ReviewTeam } from "../types";
import { DeleteTeamDialog } from "./DeleteTeamDialog";
import { EditTeamDialog } from "./EditTeamDialog";
import styles from "./TeamTable.module.css";

/**
 * Tanımlı ekipler tablosu (T-089 · US-6.2.2): ekip adı, Aktif/Pasif rozeti, programda bulunduğu
 * dönemler (`marketplace.team_periods`), bağlı ürün sayısı ve düzenle/sil işlemleri.
 */
export function TeamTable({ teams, periods }: { teams: ReviewTeam[]; periods: PeriodOption[] }) {
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <caption className="visually_hidden">Tanımlı ekipler</caption>
        <thead>
          <tr>
            <th scope="col">Ekip</th>
            <th scope="col">Durum</th>
            <th scope="col">Dönemler</th>
            <th scope="col">Ürün sayısı</th>
            <th scope="col">
              <span className="visually_hidden">İşlemler</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <ShowMore as="tr" colSpan={5} noun="ekip">
            {teams.map((team) => (
              <tr key={`${team.id}:${team.updated_at}`}>
                <th scope="row" className={styles.name}>
                  <span>{team.name}</span>
                </th>
                <td>
                  <span className={team.is_active ? `${badge.badge} ${badge.accent}` : badge.badge}>
                    {team.is_active ? "Aktif" : "Pasif"}
                  </span>
                </td>
                <td>
                  {team.periods.length > 0 ? team.periods.map((p) => p.name).join(", ") : "—"}
                </td>
                <td>{team.product_count}</td>
                <td>
                  <div className={styles.actions}>
                    <Link
                      href={`/products/teams/${team.id}`}
                      aria-label={`Sayfa içeriği: ${team.name}`}
                      className={buttonClass({ variant: "secondary", compact: true })}
                    >
                      Sayfa içeriği
                    </Link>
                    <EditTeamDialog
                      team_id={team.id}
                      periods={periods}
                      initial={{
                        name: team.name,
                        is_active: team.is_active,
                        period_ids: team.periods.map((p) => p.id),
                      }}
                      action={updateTeamAction.bind(null, team.id)}
                    />
                    <DeleteTeamDialog
                      team_name={team.name}
                      has_any_products={team.has_any_products}
                      action={deleteTeamAction.bind(null, team.id)}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </ShowMore>
        </tbody>
      </table>
    </div>
  );
}
