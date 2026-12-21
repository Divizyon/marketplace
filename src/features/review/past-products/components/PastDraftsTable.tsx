import Link from "next/link";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import { ShowMore } from "@/shared/ui/ShowMore";
import table from "@/shared/ui/table.module.css";
import { deletePastDraftAction, publishPastDraftAction } from "../actions";
import type { PastDraftRow } from "../types";
import { DeletePastDraftDialog } from "./DeletePastDraftDialog";
import styles from "./PastDraftsTable.module.css";
import { PublishPastDraftButton } from "./PublishPastDraftButton";

/** Yayımlanmamış geçmiş dönem ürün taslakları tablosu (T-086 · AC-6.1.1-04/06). */
export function PastDraftsTable({ drafts }: { drafts: PastDraftRow[] }) {
  return (
    <div className={`${table.wrap} ${styles.wrap}`}>
      <table className={`${table.table} ${styles.table}`}>
        <caption className="visually_hidden">Geçmiş dönem ürün taslakları</caption>
        <thead>
          <tr>
            <th scope="col">Ürün</th>
            <th scope="col">Dönem</th>
            <th scope="col">Ekip</th>
            <th scope="col">Yayımlama durumu</th>
            <th scope="col">
              <span className="visually_hidden">İşlemler</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <ShowMore as="tr" colSpan={5} noun="taslak">
            {drafts.map((draft) => (
              <tr key={`${draft.id}:${draft.updated_at}`}>
                <th scope="row" className={styles.name_cell}>
                  <span>{draft.name}</span>
                </th>
                <td data-label="Dönem">{draft.period_name ?? "—"}</td>
                <td data-label="Ekip">
                  {draft.team_name ? (
                    <span>
                      {draft.team_name}
                      {draft.team_is_active === false ? " (Pasif)" : ""}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td data-label="Yayımlama durumu">
                  <span
                    className={
                      draft.checklist.ready ? `${badge.badge} ${badge.accent}` : badge.badge
                    }
                  >
                    {draft.checklist.ready
                      ? "Yayımlamaya hazır"
                      : `${draft.checklist.missing.length} eksik`}
                  </span>
                </td>
                <td>
                  <div className={styles.actions}>
                    <Link
                      href={`/review/past-products/${draft.id}`}
                      className={buttonClass({ variant: "secondary", compact: true })}
                    >
                      Düzenle
                    </Link>
                    <Link
                      href={`/review/past-products/${draft.id}/guests`}
                      className={buttonClass({ variant: "secondary", compact: true })}
                    >
                      Hesapsız üyeler
                    </Link>
                    <PublishPastDraftButton
                      ready={draft.checklist.ready}
                      missing_labels={draft.checklist.missing.map((m) => m.label)}
                      action={publishPastDraftAction.bind(null, draft.id, draft.updated_at)}
                    />
                    {draft.published_at === null ? (
                      <DeletePastDraftDialog
                        product_name={draft.name}
                        action={deletePastDraftAction.bind(null, draft.id, draft.updated_at)}
                      />
                    ) : null}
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
