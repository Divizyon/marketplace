import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import ui from "@/shared/ui/layout.module.css";
import { checkSimilarProductsAction, updatePastProductAction } from "../actions";
import { loadPastProductForEdit } from "../queries";
import { revertProductTransferAction, transferProductManagementAction } from "../transfer/actions";
import { TransferManagementPanel } from "../transfer/components/TransferManagementPanel";
import { loadTransferPanelData } from "../transfer/queries";
import { PastProductForm } from "./PastProductForm";
import { PastProductLifecycleActions } from "./PastProductLifecycleActions";
import { ProductChangeHistory } from "@/shared/activity-log/ProductChangeHistory";

/** Program Ekibinin yönettiği ürünü düzenleme ve yaşam döngüsü bölümü (T-087 · US-6.1.2). */
export async function PastProductEditSection({ product_id }: { product_id: string }) {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const [result, transfer_data] = await Promise.all([
    loadPastProductForEdit(product_id),
    loadTransferPanelData(product_id),
  ]);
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

  const product = result.data;

  return (
    <div className={ui.stack_loose}>
      {product.team_is_active === false ? (
        <Notice tone="info" title="Bu ürün pasif bir ekibe bağlı (Program Ekibi yönetimi)">
          <p>
            Mevcut ürün ekibi ve Ürün Sahibi kayıtları korunur; ekip pasif olduğu sürece eski üyeler
            ürünü düzenleyemez. Ekip yeniden aktif yapıldığında yetkileri otomatik geri gelir.
          </p>
        </Notice>
      ) : null}

      <PastProductLifecycleActions
        product_id={product.id}
        product_name={product.values.name || "(Adsız ürün)"}
        status={product.status}
        is_past_period={product.is_past_period}
        updated_at={product.updated_at}
        unpublish_reason={product.unpublish_reason}
        has_pending_revision={product.has_pending_revision}
        checklist={product.checklist}
      />

      <TransferManagementPanel
        product_name={product.values.name || "(Adsız ürün)"}
        data={transfer_data}
        transferAction={transferProductManagementAction.bind(null, product.id, product.updated_at)}
        revertAction={revertProductTransferAction.bind(null, product.id, product.updated_at)}
      />

      <PastProductForm
        key={product.updated_at}
        mode="edit"
        initial={product.values}
        options={product.options}
        action={updatePastProductAction.bind(null, product.id, product.updated_at)}
        checkSimilar={checkSimilarProductsAction}
      />

      <ProductChangeHistory history={product.history} />
    </div>
  );
}
