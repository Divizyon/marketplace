import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { listProductsWithMissingInfo } from "../queries";
import { parseMissingInfoFilter } from "../schemas";
import { MissingInfoManager } from "./MissingInfoManager";

type MissingInfoSectionProps = {
  searchParams: Promise<{ field?: string | string[] }>;
};

/**
 * Program Ekibi eksik bilgi tamamlama sunucu bileşeni (T-085, AC-5.2.3-01..05).
 * Yetki ve searchParams okuduğu için sayfada <Suspense> içinde kullanılır.
 */
export async function MissingInfoSection({ searchParams }: MissingInfoSectionProps) {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const resolvedParams = await searchParams;
  const rawField = Array.isArray(resolvedParams.field)
    ? resolvedParams.field[0]
    : resolvedParams.field;
  const filter = parseMissingInfoFilter({ field: rawField });
  const result = await listProductsWithMissingInfo(filter);

  if (!result.ok) {
    const retryHref = filter.field
      ? `/review/missing-info?field=${filter.field}`
      : "/review/missing-info";
    return (
      <div className={ui.stack}>
        <ErrorMessage message={result.error} />
        <div className={ui.row}>
          <a href={retryHref} className={buttonClass({ variant: "secondary" })}>
            Tekrar dene
          </a>
        </div>
      </div>
    );
  }

  return <MissingInfoManager data={result.data} activeField={filter.field} />;
}
