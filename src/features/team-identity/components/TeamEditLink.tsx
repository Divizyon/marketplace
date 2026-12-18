import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { canDecideMarketplaceProducts, can_edit_team_identity } from "@/lib/auth/permissions";
import { getSessionUser } from "@/lib/auth/session";
import { buttonClass } from "@/shared/ui/Button";

/**
 * Halka açık ekip sayfasındaki yönetim bağlantısı. Ziyaretçi görmez. Yetki okunamazsa bağlantı
 * çizilmez ve hata loglanır: sayfa ziyaretçiye her durumda açılır.
 */
export async function TeamEditLink({ team_id }: { team_id: string }) {
  let label: string | null = null;
  try {
    if (!(await getSessionUser())) return null;
    if (await can_edit_team_identity(team_id)) label = "Ekip sayfasını düzenle";
    else if (await canDecideMarketplaceProducts()) label = "Ekip içeriğini yönet";
  } catch (error) {
    unstable_rethrow(error);
    console.error("[team-identity] TeamEditLink:", error);
  }
  if (!label) return null;
  return (
    <div>
      <Link href={`/products/teams/${team_id}`} className={buttonClass({ variant: "secondary" })}>
        {label}
      </Link>
    </div>
  );
}
