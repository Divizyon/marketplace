import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ListSearch } from "@/shared/ui/ListSearch";
import { parseSearch } from "@/shared/ui/list-search";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { Pager } from "../../components/pager";
import { PAGE_SIZE, pageHref, paginate, parsePage } from "../../pagination";
import { listManagedProducts, listPastProductDrafts } from "../queries";
import { ManagedProductsList } from "./ManagedProductsList";
import { PastDraftsTable } from "./PastDraftsTable";

/**
 * Geçmiş dönem ürün taslakları bölümü (T-086 · AC-6.1.1-04/06).
 * Yayımlanmamış taslaklar ayrı listede kalır; buradan incelemesiz yayımlanabilir veya silinebilir.
 */
export async function PastDraftsSection({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    dq?: string | string[];
    page?: string | string[];
    dp?: string | string[];
  }>;
}) {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const raw = await searchParams;
  const q = parseSearch(raw.q);
  const dq = parseSearch(raw.dq);
  const page = parsePage(raw.page);
  const dpage = parsePage(raw.dp);
  const [drafts_result, managed_result] = await Promise.all([
    listPastProductDrafts(dq),
    listManagedProducts(q),
  ]);
  const managed = paginate(managed_result.ok ? managed_result.data : [], page);
  const drafts = paginate(drafts_result.ok ? drafts_result.data : [], dpage);
  // Her listenin sayfa bağlantısı öbürünün aramasını ve sayfasını korur.
  const view = { q, dq, page: String(page), dp: String(dpage) };
  const href = (key: "page" | "dp", next: number, anchor: string) =>
    pageHref(
      "/review/past-products",
      {
        q,
        dq,
        page: key === "page" ? undefined : view.page === "1" ? undefined : view.page,
        dp: key === "dp" ? undefined : view.dp === "1" ? undefined : view.dp,
      },
      key,
      next,
      anchor,
    );

  return (
    <div className={ui.stack_loose}>
      <div className={ui.row}>
        <Link href="/review/past-products/new" className={buttonClass({ variant: "primary" })}>
          Geçmiş Dönem Ürünü Ekle
        </Link>
      </div>

      <section className={ui.stack} aria-labelledby="managed-products-title">
        <h2 id="managed-products-title">Yönettiğim Ürünler</h2>
        <ListSearch
          id="managed-q"
          label="Yönettiğim ürünlerde ara"
          value={q}
          action="/review/past-products"
          keep={{ dq: dq || undefined, dp: dpage > 1 ? String(dpage) : undefined }}
        />
        {!managed_result.ok ? (
          <ErrorMessage message={managed_result.error} />
        ) : managed_result.data.length === 0 ? (
          <p className={ui.muted}>
            {q
              ? `“${q}” için sonuç bulunamadı.`
              : "Program Ekibi yönetiminde yayımlanmış, kaldırılmış veya arşivlenmiş ürün bulunmuyor."}
          </p>
        ) : (
          <>
            <ManagedProductsList products={managed.items} />
            <Pager
              page={managed.page}
              total={managed.total}
              page_size={PAGE_SIZE}
              label="Yönettiğim ürünler sayfaları"
              href={(next) => href("page", next, "managed-products-title")}
            />
          </>
        )}
      </section>

      <section className={ui.stack} aria-labelledby="past-drafts-title">
        <h2 id="past-drafts-title">Geçmiş dönem taslakları</h2>
        <ListSearch
          id="drafts-q"
          name="dq"
          label="Taslaklarda ara"
          value={dq}
          action="/review/past-products"
          keep={{ q: q || undefined, page: page > 1 ? String(page) : undefined }}
        />
        {!drafts_result.ok ? (
          <div className={ui.stack}>
            <ErrorMessage message={drafts_result.error} />
            <div className={ui.row}>
              <Link href="/review/past-products" className={buttonClass({ variant: "secondary" })}>
                Tekrar dene
              </Link>
            </div>
          </div>
        ) : drafts_result.data.length === 0 ? (
          <p className={ui.muted}>
            {dq
              ? `“${dq}” için sonuç bulunamadı.`
              : "Henüz geçmiş dönem taslağı yok. Yeni bir geçmiş dönem ürünü eklemek için yukarıdaki düğmeyi kullan."}
          </p>
        ) : (
          <>
            <PastDraftsTable drafts={drafts.items} />
            <Pager
              page={drafts.page}
              total={drafts.total}
              page_size={PAGE_SIZE}
              label="Taslaklar sayfaları"
              href={(next) => href("dp", next, "past-drafts-title")}
            />
          </>
        )}
      </section>
    </div>
  );
}
