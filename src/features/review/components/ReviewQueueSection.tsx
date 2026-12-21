import { unstable_rethrow } from "next/navigation";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { PAGE_SIZE, pageHref, paginate, parsePage } from "../pagination";
import { listReviewQueue } from "../queue-queries";
import {
  hasActiveReviewFilters,
  parseReviewQueueFilter,
  type RawReviewSearchParams,
} from "../queue-schemas";
import { Pager } from "./pager";
import { ReviewQueueFilters } from "./ReviewQueueFilters";
import { ReviewQueueTable } from "./ReviewQueueTable";

type ReviewQueueSectionProps = {
  searchParams: Promise<RawReviewSearchParams>;
};

/**
 * Program Ekibi inceleme kuyruğu sunucu bileşeni (AC-2.1.1-01 … AC-2.1.1-04).
 * Yetki ve cookie/searchParams okuduğu için sayfada <Suspense> içinde kullanılır.
 */
export async function ReviewQueueSection({ searchParams }: ReviewQueueSectionProps) {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message="Bu sayfaya yalnızca Program Ekibi erişebilir." />;
  }

  const raw = await searchParams;
  const filter = parseReviewQueueFilter(raw);
  const result = await listReviewQueue(filter);

  if (!result.ok) {
    return <ErrorMessage message={result.error} />;
  }

  // Uygulanan filtre: listede olmayan ya da okunamayan sprint kimliği çıkarılmış hâli.
  const { items: all_items, sources, owners, sprints, filter: appliedFilter } = result.data;
  const paged = paginate(all_items, parsePage(raw.page));
  const items = paged.items;

  return (
    <div className={ui.stack}>
      <ReviewQueueFilters
        filter={appliedFilter}
        sources={sources}
        owners={owners}
        sprints={sprints}
      />
      {all_items.length === 0 ? (
        <p className={ui.muted}>
          {appliedFilter.q
            ? `“${appliedFilter.q}” için sonuç bulunamadı.`
            : hasActiveReviewFilters(appliedFilter)
              ? "Seçilen filtrelere uyan başvuru bulunamadı."
              : "İnceleme bekleyen başvuru yok."}
        </p>
      ) : (
        <>
          <ReviewQueueTable items={items} />
          <Pager
            page={paged.page}
            total={paged.total}
            page_size={PAGE_SIZE}
            label="İnceleme kuyruğu sayfaları"
            href={(next) =>
              pageHref(
                "/review",
                {
                  status: appliedFilter.status,
                  source: appliedFilter.source,
                  owner: appliedFilter.owner,
                  sprint:
                    appliedFilter.sprint === undefined ? undefined : String(appliedFilter.sprint),
                  q: appliedFilter.q,
                },
                "page",
                next,
              )
            }
          />
        </>
      )}
    </div>
  );
}
