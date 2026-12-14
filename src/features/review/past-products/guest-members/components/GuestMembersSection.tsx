import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import {
  removeGuestMemberAction,
  reorderGuestMembersAction,
  setGuestMemberVisibilityAction,
  upsertGuestMemberAction,
} from "../actions";
import { loadGuestMembersPageData } from "../queries";
import { GuestMembersEditor } from "./GuestMembersEditor";

/** Hesapsız ekip üyeleri yönetimi sunucu bölümü (T-090 · US-6.2.3). */
export async function GuestMembersSection({ product_id }: { product_id: string }) {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const result = await loadGuestMembersPageData(product_id);
  if (!result.ok) {
    return (
      <div className={ui.stack}>
        <ErrorMessage message={result.error} />
        <div className={ui.row}>
          <Link href="/review/past-products" className={buttonClass({ variant: "secondary" })}>
            Geçmiş ürünlere dön
          </Link>
        </div>
      </div>
    );
  }

  const { product_name, members, roles } = result.data;

  return (
    <div className={ui.stack_loose}>
      <div className={ui.row}>
        <p className={ui.muted}>Ürün: {product_name}</p>
        <Link href="/review/past-products" className={buttonClass({ variant: "text" })}>
          Geçmiş ürünlere dön
        </Link>
      </div>

      <GuestMembersEditor
        members={members}
        roles={roles}
        upsertAction={upsertGuestMemberAction.bind(null, product_id)}
        removeAction={removeGuestMemberAction.bind(null, product_id)}
        reorderAction={reorderGuestMembersAction.bind(null, product_id)}
        visibilityAction={setGuestMemberVisibilityAction.bind(null, product_id)}
      />
    </div>
  );
}
