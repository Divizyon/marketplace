"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Sayfayı yenilemeden sunucu verisini yeniden çeker (AC-3.3.2-01). */
export function RetryButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? "Yükleniyor…" : "Yeniden Dene"}
    </button>
  );
}
