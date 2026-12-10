import { SafeLink as Link } from "../safe-navigation";

type Props = {
  /** Gösterilen sayfa, 1'den başlar. */
  page: number;
  /** Önceki sayfanın adresi; 1. sayfada `null`. */
  previousHref: string | null;
  /** Sonraki sayfanın adresi; sonraki sayfa yoksa `null`. */
  nextHref: string | null;
};

/**
 * Vitrin listesinin sayfa gezinmesi (AC-3.3.1-01). Liste fonksiyonu toplam sayı döndürmediği için
 * yalnızca Önceki / Sonraki vardır, "Sayfa 2 / 7" yoktur (#69 ile sayfalama sözleşmesi).
 * Bağlantılar düz `<a href>`dir: JS kapalıyken de çalışır, geri tuşu önceki sayfaya döner.
 * Tek sayfalık listede hiç çizilmez.
 */
export function Pagination({ page, previousHref, nextHref }: Props) {
  if (!previousHref && !nextHref) return null;

  return (
    <nav aria-label="Sayfalama">
      {previousHref ? (
        <Link href={previousHref} rel="prev">
          Önceki
        </Link>
      ) : null}{" "}
      <span className="muted" aria-current="page">
        Sayfa {page}
      </span>{" "}
      {nextHref ? (
        <Link href={nextHref} rel="next">
          Sonraki
        </Link>
      ) : null}
    </nav>
  );
}
