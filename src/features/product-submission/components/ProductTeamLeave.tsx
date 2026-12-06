"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { leaveTeam } from "../team-actions";
import type { TeamActionState } from "../team-types";
import { TRANSFER_SECTION_ID } from "./ProductTeamTransfer";

const INITIAL_STATE: TeamActionState = {};

/**
 * "Ekipten ayrıl" (AC-1.3.1-03): Ürün Sahibi dışındaki üyeler kendini ekipten çıkarabilir.
 * Ürün Sahibi'ne bu düğme yerine sahiplik devri bölümüne giden bağlantılı bilgi gösterilir (T-017).
 * Başarılı ayrılmada action Ürünlerim'e yönlendirir (ürüne erişim biter).
 */
export function ProductTeamLeave({ productId, isOwner }: { productId: string; isOwner: boolean }) {
  const [state, formAction, pending] = useActionState(
    leaveTeam.bind(null, productId),
    INITIAL_STATE,
  );

  if (isOwner) {
    // Sahip devretmeden ayrılamaz; devir bölümüne yönlendirilir (AC-1.7.1-04 · AC-1.7.2-01).
    return (
      <p className="muted">
        Ürün Sahibi olarak ekipten ayrılamazsınız. Ayrılmak için önce{" "}
        <a href={`#${TRANSFER_SECTION_ID}`}>sahipliği ekipten başka birine devretmelisiniz</a>.
      </p>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !window.confirm(
        "Ürün ekibinden ayrılırsanız bu ürüne erişiminiz kalmaz. Ayrılmak istiyor musunuz?",
      )
    ) {
      return;
    }
    startTransition(() => formAction());
  }

  return (
    <form onSubmit={handleSubmit} className="stack">
      {state.error ? <ErrorMessage message={state.error} /> : null}
      <button type="submit" disabled={pending}>
        {pending ? "Ayrılıyor…" : "Ekipten ayrıl"}
      </button>
    </form>
  );
}
