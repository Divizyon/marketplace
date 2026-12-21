"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type SubmitEvent } from "react";
import { MemberAvatar } from "@/shared/participant-profile/MemberPreview";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { Button } from "@/shared/ui/Button";
import { CloseIcon, SearchIcon } from "@/shared/ui/icons";
import { SEARCH_MAX_LENGTH, SEARCH_PARAM, normalizeSearch } from "../filters";
import { personAvatarMix, personInitials } from "../people-search";
import { search_header_results, type HeaderSearchResults } from "../search-actions";
import { SEARCH_SYNC_EVENT, sendSearchInput, type SearchSyncDetail } from "../search-bridge";
import styles from "./SiteSearch.module.css";

const SHOWCASE_PATH = "/";
/** Üst arama paneli canlı sonuç gecikmesi (ms). */
const DROPDOWN_DELAY_MS = 250;

/**
 * Üst menüdeki arama (DESIGN.md · Arama). Ürün ve kişileri birlikte arar: yazdıkça açılır panelde
 * 'Ürünler' ve 'Kişiler' grupları ayrı görünür; kişi sonucu profil sayfasına (`/participants/[id]`),
 * ürün sonucu ürün sayfasına gider.
 *
 * Mevcut ürün arama davranışı korunur: vitrinde yazdıkça metin `search-bridge` ile vitrin formuna
 * gider (AC-3.4.2-01, -03), Enter tüm sonuçlar için vitrini `?q=` ile günceller ya da açar. Betik
 * kapalıyken form vitrine yerel GET isteği gönderir.
 */
export function SiteSearch() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const onShowcase = pathname === SHOWCASE_PATH;
  const [value, setValue] = useState(() => (onShowcase ? (params.get(SEARCH_PARAM) ?? "") : ""));
  const [open, setOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<HeaderSearchResults | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Masaüstü üst çubuğu ve mobil üst çubuk aynı anda DOM'da olduğundan kimlikler örnek başınadır.
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const requestIdRef = useRef(0);

  // Vitrin formu adresteki aramayı bildirir (geri tuşu, etiket kaldırma).
  useEffect(() => {
    function listener(event: Event) {
      const next = (event as CustomEvent<SearchSyncDetail>).detail.q;
      setValue(next);
      if (!normalizeSearch(next)) {
        clearTimeout(timerRef.current);
        requestIdRef.current += 1;
        setDropdownOpen(false);
        setResults(null);
        setError(null);
        setLoading(false);
        setActiveIndex(-1);
      }
    }
    window.addEventListener(SEARCH_SYNC_EVENT, listener);
    return () => window.removeEventListener(SEARCH_SYNC_EVENT, listener);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    return () => clearTimeout(timerRef.current);
  }, []);

  // Panel dışına tıklanınca kapat.
  useEffect(() => {
    if (!dropdownOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setDropdownOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [dropdownOpen]);

  const flatItems = results
    ? [
        ...results.products.map((product) => ({
          key: `product:${product.id}`,
          href: `/showcase/${product.slug}`,
        })),
        ...results.people.map((person) => ({
          key: `person:${person.user_id}`,
          href: person.profile_href,
        })),
      ]
    : [];

  function runSearch(normalized: string) {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    Promise.resolve(search_header_results(normalized))
      .then((response) => {
        if (requestId !== requestIdRef.current) return;
        setLoading(false);
        if (!response) {
          setResults(null);
          return;
        }
        if (!response.ok) {
          setError(response.error);
          setResults(null);
          return;
        }
        setResults(response.data);
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        setLoading(false);
        setError("Arama şu an yapılamıyor.");
        setResults(null);
      });
  }

  function scheduleSearch(raw: string) {
    clearTimeout(timerRef.current);
    const normalized = normalizeSearch(raw);
    if (!normalized) {
      requestIdRef.current += 1;
      setDropdownOpen(false);
      setResults(null);
      setError(null);
      setLoading(false);
      setActiveIndex(-1);
      return;
    }
    setDropdownOpen(true);
    setActiveIndex(-1);
    setLoading(true);
    setError(null);
    timerRef.current = setTimeout(() => runSearch(normalized), DROPDOWN_DELAY_MS);
  }

  function dismissDropdown() {
    clearTimeout(timerRef.current);
    setDropdownOpen(false);
    setActiveIndex(-1);
  }

  function handleSelectResult() {
    dismissDropdown();
    setOpen(false);
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dropdownOpen && activeIndex >= 0 && flatItems[activeIndex]) {
      const target = flatItems[activeIndex];
      handleSelectResult();
      router.push(target.href);
      return;
    }
    dismissDropdown();
    if (onShowcase && sendSearchInput({ q: value, submit: true })) return;
    const q = normalizeSearch(value);
    setOpen(false);
    router.push(q ? `/?${new URLSearchParams({ [SEARCH_PARAM]: q })}` : SHOWCASE_PATH);
  }

  function onChange(next: string) {
    setValue(next);
    if (onShowcase) sendSearchInput({ q: next, submit: false });
    scheduleSearch(next);
  }

  function onFocus() {
    const normalized = normalizeSearch(value);
    if (!normalized) return;
    setDropdownOpen(true);
    if (!results || results.query !== normalized) {
      clearTimeout(timerRef.current);
      runSearch(normalized);
    }
  }

  function close() {
    dismissDropdown();
    requestIdRef.current += 1;
    setOpen(false);
    setResults(null);
    setError(null);
    setLoading(false);
    if (value !== "") {
      setValue("");
      if (onShowcase) sendSearchInput({ q: "", submit: true });
    }
    toggleRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && dropdownOpen && flatItems.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
      return;
    }
    if (event.key === "ArrowUp" && dropdownOpen && flatItems.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1));
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "Escape" && dropdownOpen) {
      event.preventDefault();
      dismissDropdown();
    } else if (event.key === "Escape") {
      event.currentTarget.blur();
    }
  }

  const normalizedQuery = normalizeSearch(value);
  const showPanel = dropdownOpen && normalizedQuery !== "";
  const hasProducts = (results?.products.length ?? 0) > 0;
  const hasPeople = (results?.people.length ?? 0) > 0;
  const hasAnyResults = hasProducts || hasPeople;
  const showAllLink =
    results !== null &&
    hasAnyResults &&
    (results.hasMoreProducts || results.hasMorePeople || !onShowcase);

  return (
    <div ref={rootRef} className={styles.root}>
      <Button
        ref={toggleRef}
        variant="icon"
        className={styles.toggle}
        aria-label="Ara"
        aria-expanded={open}
        aria-controls={`${id}-form`}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <SearchIcon />
      </Button>
      <form
        id={`${id}-form`}
        action={SHOWCASE_PATH}
        method="get"
        role="search"
        aria-label="Ürün veya kişi ara"
        className={styles.form}
        data-open={open}
        data-filled={value !== ""}
        onSubmit={onSubmit}
      >
        <label htmlFor={`${id}-input`} className="visually_hidden">
          Ara
        </label>
        <SearchIcon className={styles.icon} />
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="search"
          name={SEARCH_PARAM}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={onFocus}
          onKeyDown={onKeyDown}
          placeholder="Ürün veya kişi ara"
          maxLength={SEARCH_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="search"
          className={styles.input}
        />
        <Button variant="icon" className={styles.close} aria-label="Aramayı kapat" onClick={close}>
          <CloseIcon />
        </Button>

        {showPanel ? (
          <div
            id={`${id}-results`}
            role="region"
            aria-label="Arama sonuçları"
            className={styles.panel}
          >
            {error ? (
              <p role="alert" className={styles.status}>
                {error}
              </p>
            ) : loading && !results ? (
              <p role="status" className={styles.status}>
                Aranıyor…
              </p>
            ) : results && !hasAnyResults ? (
              <p role="status" className={styles.status}>
                Eşleşen ürün veya kişi bulunamadı.
              </p>
            ) : results ? (
              <div className={styles.groups} aria-busy={loading}>
                {hasProducts ? (
                  <div
                    role="group"
                    aria-labelledby={`${id}-products-heading`}
                    className={styles.group}
                  >
                    <p id={`${id}-products-heading`} className={styles.group_title}>
                      Ürünler
                    </p>
                    <ul className={styles.list}>
                      {results.products.map((product, index) => (
                        <li key={product.id}>
                          <Link
                            href={`/showcase/${product.slug}`}
                            className={styles.item}
                            data-active={activeIndex === index ? "" : undefined}
                            onMouseMove={() => setActiveIndex(index)}
                            onClick={handleSelectResult}
                          >
                            <AppIcon
                              name={product.name}
                              coverUrl={product.cover_url}
                              size="sm"
                              className={styles.product_icon}
                            />
                            <span className={styles.item_text}>
                              <span className={styles.item_title}>{product.name}</span>
                              {product.category_label ? (
                                <span className={styles.item_meta}>{product.category_label}</span>
                              ) : null}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {hasPeople ? (
                  <div
                    role="group"
                    aria-labelledby={`${id}-people-heading`}
                    className={styles.group}
                  >
                    <p id={`${id}-people-heading`} className={styles.group_title}>
                      Kişiler
                    </p>
                    <ul className={styles.list}>
                      {results.people.map((person, index) => {
                        const flatIdx = results.products.length + index;
                        return (
                          <li key={person.user_id}>
                            <Link
                              href={person.profile_href}
                              className={styles.item}
                              data-active={activeIndex === flatIdx ? "" : undefined}
                              onMouseMove={() => setActiveIndex(flatIdx)}
                              onClick={handleSelectResult}
                            >
                              <MemberAvatar
                                src={person.photo_url}
                                initials={personInitials(person.name)}
                                avatar_mix={personAvatarMix(person.user_id)}
                                className={styles.person_avatar}
                              />
                              <span className={styles.item_text}>
                                <span className={styles.item_title}>{person.name}</span>
                                {person.headline ? (
                                  <span className={styles.item_meta}>{person.headline}</span>
                                ) : null}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}

                {showAllLink ? (
                  <div className={styles.footer}>
                    <Link
                      href={`/?${new URLSearchParams({ [SEARCH_PARAM]: results.query })}`}
                      className={styles.all_link}
                      onClick={handleSelectResult}
                    >
                      Tüm sonuçları gör
                    </Link>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </form>
    </div>
  );
}

/** Betik ya da adres okunmadan önceki görünüm: aynı ölçüde, vitrine GET gönderen form. */
export function SiteSearchFallback() {
  const id = useId();
  return (
    <div className={styles.root}>
      <form
        action={SHOWCASE_PATH}
        method="get"
        role="search"
        aria-label="Ürün veya kişi ara"
        className={styles.form}
      >
        <label htmlFor={`${id}-input`} className="visually_hidden">
          Ara
        </label>
        <SearchIcon className={styles.icon} />
        <input
          id={`${id}-input`}
          type="search"
          name={SEARCH_PARAM}
          placeholder="Ürün veya kişi ara"
          maxLength={SEARCH_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="search"
          className={styles.input}
        />
      </form>
    </div>
  );
}
