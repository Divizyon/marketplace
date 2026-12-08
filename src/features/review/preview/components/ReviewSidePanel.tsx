import { formatDate } from "@/shared/format";
import type { RevisionField } from "@/shared/revision/revision-fields";
import type { PreviewLink, PreviewState } from "../types";

const CHECK_LABELS = { ok: "Erişilebilir", failed: "Erişilemedi" } as const;

/** REVISION_FIELDS içinde olup ProductDetail'in göstermediği, bu yüzden rozet almayan alanlar. */
const FIELDS_NOT_ON_PAGE: ReadonlySet<RevisionField> = new Set([
  "platform",
  "source",
  "partner_id",
  "technologies",
]);

/**
 * Yan panel (AC-2.2.1-01, AC-2.2.1-04). Bağlantılar için kayıtlı kontrol sonucu gösterilir; önizleme
 * kontrolü yeniden çalıştırmaz (B-15). Zorunlu alan listesi T-058 PR2'yi bekliyor.
 */
export function ReviewSidePanel({
  state,
  links,
  changedFields,
}: {
  state: PreviewState;
  links: PreviewLink[];
  /** Bekleyen revizyonda `diffRevision` ile değişen alanlar. */
  changedFields: readonly RevisionField[];
}) {
  const hasChangesNotOnPage = changedFields.some((field) => FIELDS_NOT_ON_PAGE.has(field));

  return (
    <aside aria-label="İnceleme kontrolleri" className="stack">
      <section aria-labelledby="required-heading" className="stack">
        <h2 id="required-heading">Zorunlu alanlar</h2>
        {/* TODO(T-058 PR2): ortak zorunlu alan doğrulaması (T-013 ile birleşecek). */}
        <p className="muted">Zorunlu alan kontrolü ortak doğrulama gelince eklenecek.</p>
      </section>

      <section aria-labelledby="link-check-heading" className="stack">
        <h2 id="link-check-heading">Bağlantı kontrolü</h2>
        {links.length ? (
          <ul>
            {links.map((link) => (
              <li key={link.link_type}>
                {link.label}:{" "}
                {link.check_status ? CHECK_LABELS[link.check_status] : "Kontrol edilmedi"}
                {link.checked_at ? (
                  <span className="muted"> · {formatDate(link.checked_at)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Bağlantı yok.</p>
        )}
        <p className="muted">
          Kontrol yalnızca Canlı Demo, App Store ve Play Store bağlantılarında yapılır (B-15).
        </p>
      </section>

      {/* Değişen alanlar yalnızca incelemedeki revizyonda; geri çekilmiş ya da kapanmış
          revizyonda üst bardaki bilgilendirme yeterli. */}
      {state.kind === "revision" && state.actionable ? (
        <section aria-labelledby="changes-heading" className="stack">
          <h2 id="changes-heading">Değişen alanlar</h2>
          {/* TODO(T-058 PR2): FIELD_LABELS shared/product-rules'a taşınınca alan adları oradan
              listelenecek. */}
          {changedFields.length > 0 ? (
            <>
              <p>
                {changedFields.length} alan değişti. Sayfada gösterilen alanlar &apos;Değişti&apos;
                rozetiyle işaretli.
              </p>
              {hasChangesNotOnPage ? (
                <p className="muted">
                  <small>Bazı değişen alanlar ürün sayfasında görünmüyor.</small>
                </p>
              ) : null}
            </>
          ) : (
            <p>Yayındaki sürüme göre değişen alan yok.</p>
          )}
        </section>
      ) : null}
    </aside>
  );
}
