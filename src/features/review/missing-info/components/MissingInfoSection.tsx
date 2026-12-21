import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ListSearch } from "@/shared/ui/ListSearch";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { missingInfoHref } from "@/shared/product-rules/missing-info";
import ui from "@/shared/ui/layout.module.css";
import { PAGE_SIZE, pageHref, paginate, parsePage } from "../../pagination";
import { Pager } from "../../components/pager";
import { listProductsWithMissingInfo } from "../queries";
import { parseMissingInfoFilter } from "../schemas";
import { MissingInfoManager } from "./MissingInfoManager";

type MissingInfoSectionProps = {
  searchParams: Promise<{
    field?: string | string[];
    q?: string | string[];
    page?: string | string[];
  }>;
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
  const rawQ = Array.isArray(resolvedParams.q) ? resolvedParams.q[0] : resolvedParams.q;
  const filter = parseMissingInfoFilter({ field: rawField, q: rawQ });
  const result = await listProductsWithMissingInfo(filter);

  if (!result.ok) {
    const retryHref = missingInfoHref(filter);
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

  const paged = paginate(result.data.items, parsePage(resolvedParams.page));
  return (
    <div className={ui.stack}>
      <ListSearch
        id="missing-info-q"
        label="Ürün ara"
        value={filter.q ?? ""}
        action="/review/missing-info"
        keep={{ field: filter.field ?? undefined }}
      />
      <MissingInfoManager
        key={`${filter.field}|${filter.q}|${paged.page}`}
        data={{ ...result.data, items: paged.items }}
        activeField={filter.field}
        q={filter.q ?? ""}
      />
      <Pager
        page={paged.page}
        total={paged.total}
        page_size={PAGE_SIZE}
        label="Eksik bilgili ürünler sayfaları"
        href={(next) =>
          pageHref(
            "/review/missing-info",
            { field: filter.field ?? undefined, q: filter.q },
            "page",
            next,
          )
        }
      />
    </div>
  );
}
