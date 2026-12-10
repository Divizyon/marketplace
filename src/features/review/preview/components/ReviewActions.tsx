import Link from "next/link";
import ui from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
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
 * `own_team`: kendi ekibinin ürünü (PO 10 Ara); düğmeler `aria-disabled` + açıklama ile pasif,
 * açıklama DecisionPanel'de düğmelere bağlı gösterilir.
 */
export function ReviewActions({
  subject,
  notice,
  own_team = false,
}: {
  subject: DecisionSubject | null;
  notice: string | null;
  own_team?: boolean;
}) {
  return (
    <div className={ui.stack}>
      <Link href="/review" className={ui.small}>
        ← İnceleme kuyruğuna dön
      </Link>
      <DecisionPanel target={subject ? bind(subject) : null} own_team={own_team} />
      {!subject && !own_team && notice ? <Notice tone="info" role="status" title={notice} /> : null}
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
