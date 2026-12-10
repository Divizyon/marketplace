import { formatDate } from "@/shared/format";
import ui from "@/shared/ui/layout.module.css";
import type { RevisionField } from "@/shared/revision/revision-fields";
import type { ReviewChecklistItem } from "../checklist";
import { revisionFieldLabel } from "../field-labels";
import type { PreviewLink, PreviewState } from "../types";
import styles from "./ReviewSidePanel.module.css";

const CHECK_LABELS = { ok: "Erişilebilir", failed: "Erişilemedi" } as const;

const STATE_LABELS = {
  done: "Tamam",
  missing: "Eksik",
  invalid: "Hatalı",
  pending: "Bekliyor",
} as const;

/**
 * Yan panel (AC-2.2.1-01, AC-2.2.1-04). Bağlantılar için kayıtlı kontrol sonucu gösterilir; önizleme
 * kontrolü yeniden çalıştırmaz (B-15). Kontrol listesi ürün ekibinin gönderim değerlendirmesidir
 * (shared/product-rules); düzenleme bağlantısı yoktur, yalnızca durum ve mesaj gösterilir.
 */
export function ReviewSidePanel({
  state,
  links,
  changedFields,
  notOnPage,
  hasPartiallyVisibleImages,
  checklist,
}: {
  state: PreviewState;
  links: PreviewLink[];
  checklist: readonly ReviewChecklistItem[];
  /** Bekleyen revizyonda `diffRevision` ile değişen alanlar. */
  changedFields: readonly RevisionField[];
  /** Ürün sayfasında görünmeyen alanlar (`fieldsNotOnPage`); değişirlerse not çıkar. */
  notOnPage: readonly RevisionField[];
  hasPartiallyVisibleImages: boolean;
}) {
  const hasChangesNotOnPage = changedFields.some((field) => notOnPage.includes(field));

  return (
    <aside aria-label="İnceleme kontrolleri" className={styles.panel}>
      <section aria-labelledby="required-heading" className={styles.section}>
        <h2 id="required-heading">Zorunlu alanlar</h2>
        <ul aria-label="Kontrol listesi" className={styles.list}>
          {checklist.map((item) => (
            <li key={item.id} data-state={item.state}>
              {item.label}: {STATE_LABELS[item.state]}
              {item.message ? <span className={ui.muted}> · {item.message}</span> : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="link-check-heading" className={styles.section}>
        <h2 id="link-check-heading">Bağlantı kontrolü</h2>
        {links.length ? (
          <ul className={styles.list}>
            {links.map((link) => (
              <li key={link.link_type}>
                {link.label ?? link.link_type}:{" "}
                {link.check_status ? CHECK_LABELS[link.check_status] : "Kontrol edilmedi"}
                {link.checked_at ? (
                  <span className={ui.muted}> · {formatDate(link.checked_at)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className={`${ui.muted} ${ui.small}`}>Bağlantı yok.</p>
        )}
        <p className={`${ui.muted} ${ui.small}`}>
          Kontrol yalnızca Canlı Demo, App Store ve Play Store bağlantılarında yapılır (B-15).
        </p>
      </section>

      {/* Değişen alanlar yalnızca incelemedeki revizyonda; geri çekilmiş ya da kapanmış
          revizyonda üst bardaki bilgilendirme yeterli. */}
      {state.kind === "revision" && state.actionable ? (
        <section aria-labelledby="changes-heading" className={styles.section}>
          <h2 id="changes-heading">Değişen alanlar</h2>
          {changedFields.length > 0 ? (
            <>
              <p>
                {changedFields.length} alan değişti. Sayfada gösterilen alanlar &apos;Değişti&apos;
                rozetiyle işaretli.
              </p>
              <ul aria-label="Değişen alan adları" className={styles.list}>
                {changedFields.map((field) => (
                  <li key={field}>{revisionFieldLabel(field)}</li>
                ))}
              </ul>
              {hasPartiallyVisibleImages && changedFields.includes("images") ? (
                <p className={`${ui.muted} ${ui.small}`}>
                  Önerilen görsellerin bir kısmı önizlemede gösterilemiyor.
                </p>
              ) : null}
              {hasChangesNotOnPage ? (
                <p className={ui.muted}>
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
