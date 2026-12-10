"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import layout from "@/shared/ui/layout.module.css";

function subscribe(on_change: () => void) {
  window.addEventListener("online", on_change);
  window.addEventListener("offline", on_change);
  return () => {
    window.removeEventListener("online", on_change);
    window.removeEventListener("offline", on_change);
  };
}

/** Sayfayı yenilemeden sunucu verisini yeniden çeker (AC-3.3.2-01). */
export function RetryButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Sunucuda ve ilk çizimde çevrimiçi sayılır; uyarı yalnızca tarayıcıda çıkar.
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

  // Çevrimdışıyken router.refresh tam sayfa navigasyonuna düşer (tarayıcının hata ekranı);
  // bu yüzden bağlantı dönene kadar beklenir ve dönünce bir kez denenir.
  useEffect(() => {
    const retry_on_reconnect = () => startTransition(() => router.refresh());
    window.addEventListener("online", retry_on_reconnect);
    return () => window.removeEventListener("online", retry_on_reconnect);
  }, [router]);

  return (
    <>
      <Button
        variant="secondary"
        disabled={pending || !online}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? "Yükleniyor…" : "Yeniden Dene"}
      </Button>
      {!online && (
        <p className={`${layout.muted} ${layout.small}`} role="status">
          Bağlantı yok. Bağlantı geri gelince otomatik olarak yeniden denenecek.
        </p>
      )}
    </>
  );
}
