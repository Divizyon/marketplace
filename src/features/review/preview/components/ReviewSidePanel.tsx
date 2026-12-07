import { formatDate } from "@/shared/format";
import type { PreviewKind, PreviewLink } from "../types";

const CHECK_LABELS = { ok: "Erişilebilir", failed: "Erişilemedi" } as const;

/**
 * Yan panel (AC-2.2.1-01, AC-2.2.1-04). Bağlantılar için kayıtlı kontrol sonucu gösterilir; önizleme
 * kontrolü yeniden çalıştırmaz (B-15). Zorunlu alan listesi ve değişen alanlar ortak mantığı
 * bekliyor (README · Bekleyen önkoşul).
 */
export function ReviewSidePanel({ kind, links }: { kind: PreviewKind; links: PreviewLink[] }) {
  return (
    <aside aria-label="İnceleme kontrolleri" className="stack">
      <section aria-labelledby="required-heading" className="stack">
        <h2 id="required-heading">Zorunlu alanlar</h2>
        {/* TODO(önkoşul task — shared): ortak zorunlu alan doğrulaması (T-013 ile birleşecek). */}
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

      {kind === "revision" ? (
        <section aria-labelledby="changes-heading" className="stack">
          <h2 id="changes-heading">Değişen alanlar</h2>
          {/* TODO(önkoşul task — shared): ortak revision-diff ile yayındaki sürüme göre fark. */}
          <p className="muted">Değişen alanlar ortak karşılaştırma gelince listelenecek.</p>
        </section>
      ) : null}
    </aside>
  );
}
