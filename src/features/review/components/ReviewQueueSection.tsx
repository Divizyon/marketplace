import { unstable_rethrow } from "next/navigation";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { listReviewQueue } from "../queue-queries";
import {
  hasActiveReviewFilters,
  parseReviewQueueFilter,
  type RawReviewSearchParams,
} from "../queue-schemas";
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

  const filter = parseReviewQueueFilter(await searchParams);
  const result = await listReviewQueue(filter);

  if (!result.ok) {
    return <ErrorMessage message={result.error} />;
  }

  // Uygulanan filtre: listede olmayan ya da okunamayan sprint kimliği çıkarılmış hâli.
  const { items, sources, owners, sprints, filter: appliedFilter } = result.data;

  return (
    <div className="stack">
      <ReviewQueueFilters
        filter={appliedFilter}
        sources={sources}
        owners={owners}
        sprints={sprints}
      />
      {items.length === 0 ? (
        <p className="muted">
          {hasActiveReviewFilters(appliedFilter)
            ? "Seçilen filtrelere uyan başvuru bulunamadı."
            : "İnceleme bekleyen başvuru yok."}
        </p>
      ) : (
        <ReviewQueueTable items={items} />
      )}
    </div>
  );
}
