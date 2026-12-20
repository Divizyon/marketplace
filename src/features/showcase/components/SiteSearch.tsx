"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type SubmitEvent,
} from "react";
import { Button } from "@/shared/ui/Button";
import { CloseIcon, SearchIcon } from "@/shared/ui/icons";
import {
  readSidebarCollapsed,
  setSidebarCollapsed,
  subscribeSidebarCollapsed,
} from "@/shared/ui/sidebar";
import { SEARCH_MAX_LENGTH, SEARCH_PARAM, normalizeSearch } from "../filters";
import { SEARCH_SYNC_EVENT, sendSearchInput, type SearchSyncDetail } from "../search-bridge";
import styles from "./SiteSearch.module.css";

const SHOWCASE_PATH = "/";

/**
 * Üst menüdeki arama (DESIGN.md · Arama). Vitrinde yazdıkça sonuçları günceller: metin
 * `search-bridge` ile vitrin formuna gider, gezinmeyi form yapar (AC-3.4.2-01, -03). Başka sayfada
 * Enter vitrine `?q=` ile gider. Betik kapalıyken form vitrine yerel GET isteği gönderir.
 *
 * Masaüstünde kapalıyken yalnız büyüteç kadar küçük bir kutudur; tıklayınca sağa doğru açılır, boşken
 * odak gidince kapanır (CSS `:focus-within`; arama metni varsa açık kalır). Alanda yazı yoktur.
 * Mobilde yalnızca ikon buton görünür; basınca menünün altında tam genişlikte arama alanı açılır.
 * Kapatınca (× ya da Esc) arama temizlenir.
 */
export function SiteSearch() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const onShowcase = pathname === SHOWCASE_PATH;
  const [value, setValue] = useState(() => (onShowcase ? (params.get(SEARCH_PARAM) ?? "") : ""));
  const [open, setOpen] = useState(false);
  const sidebarCollapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    readSidebarCollapsed,
    () => false,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  function expandSidebarForSearch() {
    // Mobilde kenar çubuğu daralmaz; masaüstü tercihini mobil aramada silme.
    if (!window.matchMedia("(min-width: 681px)").matches) return;
    if (!readSidebarCollapsed()) return;
    setSidebarCollapsed(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  // Vitrin formu adresteki aramayı bildirir (geri tuşu, etiket kaldırma).
  useEffect(() => {
    function listener(event: Event) {
      setValue((event as CustomEvent<SearchSyncDetail>).detail.q);
    }
    window.addEventListener(SEARCH_SYNC_EVENT, listener);
    return () => window.removeEventListener(SEARCH_SYNC_EVENT, listener);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (onShowcase && sendSearchInput({ q: value, submit: true })) return;
    const q = normalizeSearch(value);
    router.push(q ? `/?${new URLSearchParams({ [SEARCH_PARAM]: q })}` : SHOWCASE_PATH);
  }

  function onChange(next: string) {
    setValue(next);
    if (onShowcase) sendSearchInput({ q: next, submit: false });
  }

  function close() {
    setOpen(false);
    if (value !== "") {
      setValue("");
      if (onShowcase) sendSearchInput({ q: "", submit: true });
    }
    toggleRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "Escape") {
      event.currentTarget.blur();
    }
  }

  return (
    <div className={styles.root}>
      <Button
        ref={toggleRef}
        variant="icon"
        className={styles.toggle}
        aria-label="Ara"
        aria-expanded={open}
        aria-controls="site-search"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <SearchIcon />
      </Button>
      <form
        id="site-search"
        action={SHOWCASE_PATH}
        method="get"
        role="search"
        aria-label="Ürün ara"
        className={styles.form}
        data-open={open}
        data-filled={value !== ""}
        onSubmit={onSubmit}
      >
        <label htmlFor="site-search-input" className="visually_hidden">
          Ara
        </label>
        <SearchIcon className={styles.icon} />
        <input
          ref={inputRef}
          id="site-search-input"
          type="search"
          name={SEARCH_PARAM}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onPointerDown={expandSidebarForSearch}
          onFocus={expandSidebarForSearch}
          onKeyDown={onKeyDown}
          title={sidebarCollapsed ? "Ara" : undefined}
          maxLength={SEARCH_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="search"
          className={styles.input}
        />
        <Button variant="icon" className={styles.close} aria-label="Aramayı kapat" onClick={close}>
          <CloseIcon />
        </Button>
      </form>
    </div>
  );
}

/** Betik ya da adres okunmadan önceki görünüm: aynı ölçüde, vitrine GET gönderen form. */
export function SiteSearchFallback() {
  return (
    <div className={styles.root}>
      <form
        action={SHOWCASE_PATH}
        method="get"
        role="search"
        aria-label="Ürün ara"
        className={styles.form}
      >
        <label htmlFor="site-search-input" className="visually_hidden">
          Ara
        </label>
        <SearchIcon className={styles.icon} />
        <input
          id="site-search-input"
          type="search"
          name={SEARCH_PARAM}
          maxLength={SEARCH_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="search"
          className={styles.input}
        />
      </form>
    </div>
  );
}
