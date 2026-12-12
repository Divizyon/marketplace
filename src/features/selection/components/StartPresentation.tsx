import Link from "next/link";
import { Button, buttonClass } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";
import { PRESENT_PATH } from "../paths";
import { start_blocked_reason } from "../presentation";
import type { SelectionDetailData, SelectionProductItem } from "../types";

/**
 * Seçki detayındaki "Sunumu Başlat" (AC-4.2.1-01): Taslak (prova) ve Yayında seçkide, en az bir
 * vitrin ürünü varsa sahne ekranına götürür; değilse pasif ve nedeni yanında yazar.
 */
export function StartPresentation({
  selection,
  items,
}: {
  selection: SelectionDetailData;
  items: readonly SelectionProductItem[];
}) {
  const reason = start_blocked_reason(
    selection,
    items.map((item) => ({
      product_id: item.product.id,
      position: item.position,
      is_public: !item.unpublished,
    })),
  );
  if (!reason) {
    return (
      <div className={layout.row}>
        <Link href={PRESENT_PATH(selection.id)} className={buttonClass({ variant: "secondary" })}>
          Sunumu Başlat
        </Link>
      </div>
    );
  }
  return (
    <div className={layout.row}>
      <Button variant="secondary" disabled aria-describedby="start-presentation-reason">
        Sunumu Başlat
      </Button>
      <p id="start-presentation-reason" className={`${layout.muted} ${layout.small}`}>
        {reason}
      </p>
    </div>
  );
}
