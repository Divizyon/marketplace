"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useSyncExternalStore,
  useTransition,
  type ComponentProps,
} from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

/**
 * Çevrimdışıyken router.push ve <Link> tam sayfa gezinmesine düşer (tarayıcının hata ekranı).
 * Vitrin gezinmeleri (filtre, sıralama, sayfalama) bu yardımcıdan geçer: çevrimdışıysa gezinme
 * yapılmaz, hedef adres bekletilir ve ConnectionNotice hata ile "Yeniden Dene"yi gösterir (AC-3.3.2-01).
 */

// Tek sekmede tek vitrin vardır; bekleyen adres modül düzeyinde tutulur.
let blocked: string | null = null;
const listeners = new Set<() => void>();

function set_blocked(href: string | null) {
  blocked = href;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const get_blocked = () => blocked;
const get_blocked_on_server = () => null;

/** `href`'e gider; çevrimdışıysa gitmez, adresi bekletir. Çağıran isterse startTransition içinde çağırır. */
export function useSafeNavigate() {
  const router = useRouter();
  return useCallback(
    (href: string) => {
      if (!navigator.onLine) {
        set_blocked(href);
        return;
      }
      set_blocked(null);
      router.push(href, { scroll: false });
    },
    [router],
  );
}

/** Çevrimiçiyken düz <Link>; çevrimdışıyken sade sol tıklama gezinmek yerine hatayı gösterir. */
export function SafeLink({ href, onClick, ...rest }: ComponentProps<typeof Link>) {
  return (
    <Link
      href={href}
      onClick={(event) => {
        onClick?.(event);
        const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
        if (navigator.onLine || event.defaultPrevented || modified || event.button !== 0) return;
        event.preventDefault();
        set_blocked(typeof href === "string" ? href : (href.href ?? "/"));
      }}
      {...rest}
    />
  );
}

/** Engellenen gezinme varsa bağlantı hatasını ve "Yeniden Dene"yi gösterir; bağlantı gelince kendiliğinden dener. */
export function ConnectionNotice() {
  const pending_href = useSyncExternalStore(subscribe, get_blocked, get_blocked_on_server);
  const navigate = useSafeNavigate();
  const [pending, startTransition] = useTransition();

  // Vitrinden çıkılınca bekleyen gezinme düşer; dönüşte eski hata görünmesin.
  useEffect(() => () => set_blocked(null), []);

  useEffect(() => {
    if (pending_href === null) return;
    const retry = () => startTransition(() => navigate(pending_href));
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [pending_href, navigate]);

  if (pending_href === null) return null;
  return (
    <div className="stack">
      <ErrorMessage message="Bağlantı yok. Seçiminiz uygulanamadı; bağlantı geri gelince otomatik olarak yeniden denenecek." />
      <div>
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => navigate(pending_href))}
        >
          {pending ? "Yükleniyor…" : "Yeniden Dene"}
        </button>
      </div>
    </div>
  );
}
