import Link from "next/link";
import layout from "@/shared/ui/layout.module.css";
import { list_my_teams } from "../queries";

/**
 * Ürünlerim'deki ekip bağlantıları (AC-7.3.2-01). Yayında ürünü olmayan ekibin halka açık sayfası
 * yoktur; üye düzenleme ekranına buradan ulaşır. Okunamazsa çizilmez, ürün listesini bozmaz.
 */
export async function MyTeamLinks({ user_id }: { user_id: string }) {
  const teams = await list_my_teams(user_id);
  if (!teams.ok || teams.data.length === 0) return null;
  return (
    <p className={layout.row}>
      <span className={layout.muted}>Ekip sayfan:</span>
      {teams.data.map(({ id, name }) => (
        <Link key={id} href={`/products/teams/${id}`}>
          {name}
        </Link>
      ))}
    </p>
  );
}
