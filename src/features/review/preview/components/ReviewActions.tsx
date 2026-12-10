import Link from "next/link";
import {
  approve_product_revision,
  publish_product,
  reject_product,
  reject_product_revision,
} from "../../decision/actions";
import type { PreviewKind } from "../types";
import { DecisionPanel, type DecisionTarget } from "./DecisionPanel";

/** İncelemedeki başvuru: kimlik ve beklenen sürüm (DB'den geldiği gibi, Date'e çevrilmez). */
export type DecisionSubject = {
  kind: PreviewKind;
  /** İlk başvuruda `products.id`, revizyonda `product_revisions.id`. */
  id: string;
  /** İlk başvuruda ürünün, revizyonda revizyonun `updated_at` metni. */
  updated_at: string;
  /** Onay penceresinde gösterilen ürün adı. */
  product_name: string;
  has_partner: boolean;
};

/**
 * Üst bar (AC-2.2.1-01, AC-2.2.1-04): kuyruğa dönüş, onay/ret ve geri çekilme bildirimi.
 * Karar action'ları (review/decision, T-020/T-021) burada sunucuda kimlik ve sürümle bağlanır:
 *  - ilk başvuru → `publish_product` / `reject_product`
 *  - bekleyen revizyon → `approve_product_revision` / `reject_product_revision`
 * `subject` yoksa (başvuru incelemede değil) düğmeler pasif ve bilgilendirme görünür.
 */
export function ReviewActions({
  subject,
  notice,
}: {
  subject: DecisionSubject | null;
  notice: string | null;
}) {
  return (
    <div className="stack">
      <Link href="/review">← İnceleme kuyruğuna dön</Link>
      <DecisionPanel target={subject ? bind(subject) : null} />
      {!subject && notice ? (
        <p role="status" className="alert">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

function bind(subject: DecisionSubject): DecisionTarget {
  const { kind, id, updated_at, product_name, has_partner } = subject;
  return kind === "submission"
    ? {
        kind,
        product_name,
        has_partner,
        approve: publish_product.bind(null, id, updated_at),
        reject: reject_product.bind(null, id, updated_at),
      }
    : {
        kind,
        product_name,
        has_partner,
        approve: approve_product_revision.bind(null, id, updated_at),
        reject: reject_product_revision.bind(null, id, updated_at),
      };
}
