import { formatDate } from "@/shared/format";
import { FIELD_LABELS } from "@/shared/product-rules/fields";
import type { RevisionField } from "@/shared/revision/revision-fields";
import type { ReviewChecklistItem } from "../checklist";
import type { PreviewLink, PreviewState } from "../types";

const CHECK_LABELS = { ok: "Erişilebilir", failed: "Erişilemedi" } as const;

const STATE_LABELS = {
  done: "Tamam",
  missing: "Eksik",
  invalid: "Hatalı",
  pending: "Bekliyor",
} as const;

/** REVISION_FIELDS içinde olup ProductDetail'in göstermediği, bu yüzden rozet almayan alanlar. */
const FIELDS_NOT_ON_PAGE: ReadonlySet<RevisionField> = new Set([
  "platform",
  "source",
  "partner_id",
  "technologies",
]);

/**
 * Revizyon alanının Türkçe adı. `video_url` ürün alanı kurallarında (ProductDraft) yok; adı ürün
 * ekibinin formundaki ve ret notundaki ile aynı.
 */
function fieldLabel(field: RevisionField): string {
  return field === "video_url" ? "Tanıtım videosu" : FIELD_LABELS[field];
}

/**
 * Yan panel (AC-2.2.1-01, AC-2.2.1-04). Bağlantılar için kayıtlı kontrol sonucu gösterilir; önizleme
 * kontrolü yeniden çalıştırmaz (B-15). Kontrol listesi ürün ekibinin gönderim değerlendirmesidir
 * (shared/product-rules); düzenleme bağlantısı yoktur, yalnızca durum ve mesaj gösterilir.
 */
export function ReviewSidePanel({
  state,
  links,
  changedFields,
  checklist,
}: {
  state: PreviewState;
  links: PreviewLink[];
  checklist: readonly ReviewChecklistItem[];
  /** Bekleyen revizyonda `diffRevision` ile değişen alanlar. */
  changedFields: readonly RevisionField[];
}) {
  const hasChangesNotOnPage = changedFields.some((field) => FIELDS_NOT_ON_PAGE.has(field));

  return (
    <aside aria-label="İnceleme kontrolleri" className="stack">
      <section aria-labelledby="required-heading" className="stack">
        <h2 id="required-heading">Zorunlu alanlar</h2>
        <ul aria-label="Kontrol listesi">
          {checklist.map((item) => (
            <li key={item.id} data-state={item.state}>
              {item.label}: {STATE_LABELS[item.state]}
              {item.message ? <span className="muted"> · {item.message}</span> : null}
            </li>
          ))}
        </ul>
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
          {changedFields.length > 0 ? (
            <>
              <p>
                {changedFields.length} alan değişti. Sayfada gösterilen alanlar &apos;Değişti&apos;
                rozetiyle işaretli.
              </p>
              <ul aria-label="Değişen alan adları">
                {changedFields.map((field) => (
                  <li key={field}>{fieldLabel(field)}</li>
                ))}
              </ul>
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
