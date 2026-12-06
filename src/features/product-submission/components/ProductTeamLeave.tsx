"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { leaveTeam } from "../team-actions";
import type { TeamActionState } from "../team-types";

const INITIAL_STATE: TeamActionState = {};

/**
 * "Ekipten ayrıl" (AC-1.3.1-03): Ürün Sahibi dışındaki üyeler kendini ekipten çıkarabilir.
 * Ürün Sahibi'ne bu düğme yerine sahiplik devri gerektiğini söyleyen bilgi gösterilir.
 * Başarılı ayrılmada action Ürünlerim'e yönlendirir (ürüne erişim biter).
 */
export function ProductTeamLeave({ productId, isOwner }: { productId: string; isOwner: boolean }) {
  const [state, formAction, pending] = useActionState(
    leaveTeam.bind(null, productId),
    INITIAL_STATE,
  );

  if (isOwner) {
    // TODO(T-017 · US-1.7.2): sahiplik devri ekranı gelince buraya ona giden bağlantı eklenecek.
    // Devir bu task'ın (T-016) kapsamında değildir; şimdilik yalnızca bilgi gösterilir (AC-1.7.1-04).
    return (
      <p className="muted">
        Ürün Sahibi olarak ekipten ayrılamazsınız. Ayrılmak için önce sahipliği ekipten başka birine
        devretmelisiniz.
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
