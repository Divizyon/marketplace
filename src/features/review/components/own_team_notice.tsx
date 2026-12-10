import badge from "@/shared/ui/badge.module.css";
import ui from "@/shared/ui/layout.module.css";
import { OWN_TEAM_BADGE, OWN_TEAM_PRODUCT } from "../own_team";

/**
 * Kendi ekibinin ürünü için pasif düğme kalıbı (PO 10 Ara 17:25, madde 3).
 *  - `disabled` yerine `aria-disabled`: düğme klavyeyle odaklanır, ekran okuyucu açıklamaya ulaşır,
 *    `title` üzerine gelince görünür. Tıklama hiçbir şey yapmaz (çağıran onClick'i bağlamaz).
 *  - Açıklama sayfada görünür (`OwnTeamNotice`); düğme ona `aria-describedby` ile bağlanır.
 */
export function own_team_button_props(notice_id: string) {
  return {
    "aria-disabled": true,
    title: OWN_TEAM_PRODUCT,
    "aria-describedby": notice_id,
  } as const;
}

/** Pasif düğmelerin görünür açıklaması. `id` düğmelerin `aria-describedby` değeridir. */
export function OwnTeamNotice({ id }: { id: string }) {
  return (
    <p id={id} className={`${ui.muted} ${ui.small}`}>
      {OWN_TEAM_PRODUCT}
    </p>
  );
}

/** Kuyruk ve listelerde "Kendi ekibiniz" rozeti; açıklama üzerine gelince görünür. */
export function OwnTeamBadge() {
  return (
    <span className={badge.badge} title={OWN_TEAM_PRODUCT}>
      {OWN_TEAM_BADGE}
    </span>
  );
}
