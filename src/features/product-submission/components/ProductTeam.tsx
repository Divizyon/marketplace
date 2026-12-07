import type { ProductTeamView } from "../team-types";
import { ProductTeamAddForm } from "./ProductTeamAddForm";
import { ProductTeamLeave } from "./ProductTeamLeave";
import { ProductTeamMemberRow } from "./ProductTeamMemberRow";
import { ProductTeamTransfer } from "./ProductTeamTransfer";

/**
 * Ürün ekibi ekranı (T-010 · US-1.3.1; sahiplik devri T-017 · US-1.7.2). Saf bileşen: veriyi prop olarak alır, okumaz.
 * Ekip değişikliği incelemeye gitmez, kaydedildiği anda geçerli olur (AC-1.3.1-05).
 * Vitrinde üye adlarının gösterimi (AC-1.3.1-04) profil görünürlük iznine bağlıdır, bu ekranın
 * kapsamında değildir (AGENTS.md · Açık konular).
 */
export function ProductTeam({ team }: { team: ProductTeamView }) {
  const { product, members, roles, candidates, viewer } = team;

  return (
    <div className="stack">
      <p className="muted">
        {product.name ? `${product.name} · ` : ""}Ekip değişiklikleri incelemeye gitmeden,
        kaydedildiği anda geçerli olur.
      </p>

      <h2>Ekip üyeleri</h2>
      <ul className="stack" style={{ padding: 0, listStyle: "none" }}>
        {members.map((member) => (
          <ProductTeamMemberRow
            key={member.user_id}
            productId={product.id}
            member={member}
            roles={roles}
            canRemove={viewer.isOwner && !member.is_owner}
          />
        ))}
      </ul>

      {viewer.isOwner ? (
        <ProductTeamAddForm productId={product.id} candidates={candidates} roles={roles} />
      ) : null}

      {/* Sahip olmayana da çizilir: devirden sonra başarı mesajı için (ProductTeamTransfer). */}
      <ProductTeamTransfer productId={product.id} members={members} isOwner={viewer.isOwner} />

      <ProductTeamLeave productId={product.id} isOwner={viewer.isOwner} />
    </div>
  );
}
