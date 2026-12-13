import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { PROGRAM_TEAM_REQUIRED, requireProgramTeam } from "@/lib/auth/permissions";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import { checkSimilarProductsAction, createPastProductAction } from "../actions";
import { loadPastProductFormOptions } from "../queries";
import { PastProductForm } from "./PastProductForm";

/** Yeni geçmiş dönem ürünü oluşturma bölümü (T-086 · US-6.1.1). */
export async function NewPastProductSection() {
  try {
    await requireProgramTeam();
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  }

  const options = await loadPastProductFormOptions();
  if (!options.ok) {
    return (
      <div className={ui.stack}>
        <ErrorMessage message={options.error} />
        <div className={ui.row}>
          <Link href="/review/past-products/new" className={buttonClass({ variant: "secondary" })}>
            Tekrar dene
          </Link>
        </div>
      </div>
    );
  }

  return (
    <PastProductForm
      options={options.data}
      action={createPastProductAction}
      checkSimilar={checkSimilarProductsAction}
    />
  );
}
