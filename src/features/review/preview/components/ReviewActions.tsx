import Link from "next/link";

/**
 * Üst bar (AC-2.2.1-01, AC-2.2.1-04): kuyruğa dönüş, onay/ret butonları ve geri çekilme bildirimi.
 * TODO(T-020/T-021): butonlar şimdilik yalnızca yerleşim için; işlevleri T-020 (onay ve yayın) ve
 * T-021 (gerekçeyle geri çevirme) ile gelir. O zamana kadar her durumda pasif.
 */
export function ReviewActions({
  actionable,
  notice,
}: {
  actionable: boolean;
  notice: string | null;
}) {
  return (
    <div className="stack">
      <Link href="/review">← İnceleme kuyruğuna dön</Link>
      <div role="group" aria-label="İnceleme kararı" style={{ display: "flex", gap: "0.5rem" }}>
        {/* TODO(T-020): `actionable` ise etkinleşecek. */}
        <button type="button" disabled title={actionable ? "T-020 ile gelecek" : undefined}>
          Onayla ve yayımla
        </button>
        {/* TODO(T-021): `actionable` ise etkinleşecek. */}
        <button type="button" disabled title={actionable ? "T-021 ile gelecek" : undefined}>
          Geri çevir
        </button>
      </div>
      {!actionable && notice ? (
        <p role="status" className="alert">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
