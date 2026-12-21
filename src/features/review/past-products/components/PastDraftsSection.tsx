import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ListSearch } from "@/shared/ui/ListSearch";
import { parseSearch } from "@/shared/ui/list-search";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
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
  searchParams: Promise<{ q?: string | string[]; dq?: string | string[] }>;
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
  const [drafts_result, managed_result] = await Promise.all([
    listPastProductDrafts(dq),
    listManagedProducts(q),
  ]);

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
          keep={{ dq: dq || undefined }}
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
          <ManagedProductsList products={managed_result.data} />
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
          keep={{ q: q || undefined }}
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
          <PastDraftsTable drafts={drafts_result.data} />
        )}
      </section>
    </div>
  );
}
