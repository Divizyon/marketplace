"use client";

import { usePathname } from "next/navigation";
import { isReviewPath } from "@/features/review/components/review_links";
import { PanelSwitchLink } from "@/features/review/components/PanelSwitchLink";
import { ReviewSidebarNav } from "@/features/review/components/ReviewSidebarNav";
import { SidebarNav, SidebarNavFallback } from "@/shared/ui/SidebarNav";

/**
 * Kenar çubuğunun menüsü: Program Ekibi `/review` altındayken panel menüsü, diğer her durumda vitrin
 * menüsü (Program Ekibi'nde üstünde panele dönüş düğmesiyle). Kök layout gezinmede yeniden çizilmediği için adres istemcide okunur; `program_team`
 * sunucudan gelir ve yalnız görünürlüktür, erişimi inceleme layout'u denetler.
 */
export function SidebarMenu({
  signed_in,
  program_team,
}: {
  signed_in: boolean;
  program_team: boolean;
}) {
  const pathname = usePathname();
  const in_panel = program_team && isReviewPath(pathname);
  return (
    <>
      {/* İki menüde de aynı düğme: geçişte yerinde kalır, animasyonu bölünmez. */}
      {program_team ? <PanelSwitchLink to={in_panel ? "showcase" : "review"} /> : null}
      {in_panel ? <ReviewSidebarNav /> : <SidebarNav signedIn={signed_in} />}
    </>
  );
}

/** Yetki okunurken `/review` altında boş kalır; vitrin menüsü bir an görünüp değişmesin. */
export function SidebarMenuFallback() {
  return isReviewPath(usePathname()) ? null : <SidebarNavFallback />;
}
