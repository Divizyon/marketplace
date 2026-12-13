import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { checkSimilarProductsAction, updatePastProductAction } from "../actions";
import { loadPastProductForEdit } from "../queries";
import { PastProductForm } from "./PastProductForm";
import { PastProductLifecycleActions } from "./PastProductLifecycleActions";

/** Program Ekibinin yönettiği ürünü düzenleme ve yaşam döngüsü bölümü (T-087 · US-6.1.2). */
export async function PastProductEditSection({ product_id }: { product_id: string }) {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const result = await loadPastProductForEdit(product_id);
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
      <PastProductLifecycleActions
        product_id={product.id}
        product_name={product.values.name || "(Adsız ürün)"}
        status={product.status}
        updated_at={product.updated_at}
        unpublish_reason={product.unpublish_reason}
        checklist={product.checklist}
      />

      <PastProductForm
        key={product.updated_at}
        mode="edit"
        initial={product.values}
        options={product.options}
        action={updatePastProductAction.bind(null, product.id, product.updated_at, product.status)}
        checkSimilar={checkSimilarProductsAction}
      />
    </div>
  );
}
