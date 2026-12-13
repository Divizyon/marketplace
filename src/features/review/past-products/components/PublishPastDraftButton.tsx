"use client";

import { startTransition, useActionState } from "react";
import { INITIAL_FORM_STATE } from "@/shared/result";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import type { PastDraftAction } from "../types";

/** Taslak listesinden incelemesiz doğrudan yayımlama düğmesi (T-086 · AC-6.1.1-04). */
export function PublishPastDraftButton({
  ready,
  missing_labels,
  action,
}: {
  ready: boolean;
  missing_labels: string[];
  action: PastDraftAction;
}) {
  const [state, submit, pending] = useActionState(action, INITIAL_FORM_STATE);

  if (!ready) {
    return (
      <span className={`${ui.small} ${ui.muted}`}>Eksik: {missing_labels.join(", ")}</span>
    );
  }

  return (
    <div className={ui.stack}>
      <Button
        variant="primary"
        compact
        disabled={pending}
        onClick={() => startTransition(() => submit())}
      >
        {pending ? "Yayımlanıyor…" : "Yayımla"}
      </Button>
      {state.error ? <ErrorMessage message={state.error} /> : null}
    </div>
  );
}
