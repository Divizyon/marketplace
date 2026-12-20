"use client";

import { useLayoutEffect, useRef } from "react";
import styles from "./ShowcaseTitle.module.css";

/** Bu kadar aşağı kaydırınca yazı köşeye uçar; bunun altına dönünce geri gelir (px, aradaki boşluk titremeyi önler). */
const DOCK_AT = 48;
const UNDOCK_AT = 16;
/** Uçuş: --ease eğrisi (DESIGN.md · Hareket), yavaş süreye yakın. */
const FLIGHT: KeyframeAnimationOptions = {
  duration: 560,
  easing: "cubic-bezier(0.23, 1, 0.32, 1)",
};

type State = "visible" | "docking" | "docked" | "undocking";

/** Bu oturumda başlık daha önce bağlandı mı: ilk açılışta uçuş yok, menüden dönüşte köşeden gelir. */
let mountedBefore = false;
/** Vitrin'den başka menüye geçerken köşeye uçan kopya (Vitrin'e hemen dönülürse iptal edilir). */
let handoff: Animation | null = null;

/** Etkin temadaki köşe marka görsellerinin çözülmüş olmasını bekler (`display: none` olanı atlar). */
function decodeVisibleImages(target: HTMLElement) {
  const all = [...target.querySelectorAll("img")];
  const visible = all.filter((img) => getComputedStyle(img).display !== "none");
  const list = visible.length > 0 ? visible : all;
  return Promise.all(list.map((img) => img.decode?.().catch(() => undefined)));
}

/**
 * Vitrin'den ayrılırken: başlığın son yerinden köşedeki markaya bir kopya uçar. Uçuş boyunca
 * köşedeki marka gizli, kenar çubuğu öğeleri aşağı kayar (`data-brand-flight`, AppSidebar.module.css).
 */
function handoffToCorner(from: DOMRect, image: HTMLImageElement | undefined, target: HTMLElement) {
  if (!image) return;
  const root = document.documentElement;
  const b = target.getBoundingClientRect();
  if (b.width === 0) return;
  const clone = image.cloneNode() as HTMLImageElement;
  clone.removeAttribute("class"); // giriş animasyonu yeniden oynamasın
  clone.setAttribute("aria-hidden", "true");
  const to = `translate(${b.left - from.left}px, ${b.top - from.top}px) scale(${b.width / from.width})`;
  Object.assign(clone.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: "auto",
    margin: "0",
    zIndex: "50",
    transformOrigin: "0 0",
    pointerEvents: "none",
    transform: to,
  });
  document.body.append(clone);
  root.dataset.brandFlight = "";
  const anim = clone.animate([{ transform: "none" }, { transform: to }], FLIGHT);
  handoff = anim;
  let cancelled = false;
  const end = () => {
    cancelled = true;
    clone.remove();
    delete root.dataset.brandFlight;
    if (handoff === anim) handoff = null;
  };
  const settle = () =>
    decodeVisibleImages(target).then(() => {
      if (cancelled || handoff !== anim) return;
      // Önce alttaki köşe markasını aç, iki kare çizilsin, sonra üstteki kopyayı kaldır.
      delete root.dataset.brandFlight;
      requestAnimationFrame(() => {
        if (cancelled || handoff !== anim) return;
        requestAnimationFrame(() => {
          if (cancelled || handoff !== anim) return;
          end();
        });
      });
    });
  anim.finished.then(settle, end);
}

/** "matrix(a, b, c, d, e, f)" ya da "none" → çeviri ve ölçek (yalnız translate + scale kullanılır). */
export function parseMatrix(value: string) {
  const n = value
    .match(/^matrix\((.+)\)$/)?.[1]
    .split(",")
    .map(Number);
  return n ? { x: n[4], y: n[5], scale: n[0] } : { x: 0, y: 0, scale: 1 };
}

/**
 * Vitrinin büyük, ortalanmış "Marketplace" başlığı (DESIGN.md · Vitrin). Biraz kaydırınca kopyası
 * süreye bağlı bir yayla küçülerek kenar çubuğundaki marka yerine uçar (tekerlek adımından bağımsız,
 * yarıda yön değişirse bulunduğu yerden döner). Uçuş başlarken kenar çubuğu öğeleri ona yer açmak için
 * aşağı kayar; varınca gerçek marka bağlantısı görünür (`data-hero-brand`, AppSidebar.module.css).
 * Geri dönüşte varış noktası başlığın canlı konumudur (kaydırma sürse de tam yerine iner). Başka
 * menüye geçerken yazı köşeye uçar, menüden Vitrin'e dönünce köşeden gelir; diğer sayfalarda sabit durur.
 * Ayrılış ölçümü eski sayfa ekrandan kalkmadan yapılmalı: bu yüzden `useLayoutEffect`.
 */
export function ShowcaseTitle() {
  const headerRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLSpanElement>(null);
  const flierRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const hero = heroRef.current;
    const flier = flierRef.current;
    const target = document.querySelector<HTMLElement>("[data-brand-target]");
    if (!header || !hero || !flier || !target) return;
    const reduce = window.matchMedia("not all");

    // Menüden dönüşte (ilk açılış değil) yazı köşeden gelir; kaydırılmış açılırsa köşede kalır.
    const root = document.documentElement;
    const arriving =
      mountedBefore &&
      window.scrollY <= DOCK_AT &&
      !reduce.matches &&
      target.getBoundingClientRect().width > 0;
    mountedBefore = true;
    handoff?.cancel();
    let state: State = window.scrollY > DOCK_AT ? "docked" : "visible";
    header.dataset.heroBrand = state;
    root.dataset.heroBrand = state;
    let lastHero = hero.getBoundingClientRect();
    // Köşedeki etkin marka görseli gizli başlar; önceden çözülsün ki göründüğü kare boş kalmasın.
    const cornerReady = () => decodeVisibleImages(target);
    void cornerReady();
    let corner = "none";
    let flight: Animation | null = null;
    let flightId = 0;
    const set = (next: State) => {
      flightId++;
      state = next;
      header.dataset.heroBrand = next;
      root.dataset.heroBrand = next;
    };

    /**
     * Kopyayı başlığın şu anki yerine taşır ama ekranda olduğu yerde bırakır (uçuş yarıda
     * dönerse sayfa o arada kaymış olabilir). Köşedeki hâlinin transform'unu günceller.
     */
    function rebase() {
      const m = parseMatrix(getComputedStyle(flier!).transform);
      // İptal öncesi gerçek ekran konumunu oku; iptal sonrası transform hedefe sıçrar.
      const was = flier!.getBoundingClientRect();
      flight?.cancel();
      const a = hero!.getBoundingClientRect();
      const b = target!.getBoundingClientRect();
      // Görsel konum = taban + çeviri; taban değişince çeviriyi o kadar kaydır.
      const baseX = was.left - m.x;
      const baseY = was.top - m.y;
      Object.assign(flier!.style, {
        left: `${a.left}px`,
        top: `${a.top}px`,
        width: `${a.width}px`,
      });
      flier!.style.transform = `translate(${m.x + baseX - a.left}px, ${m.y + baseY - a.top}px) scale(${m.scale})`;
      corner = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})`;
    }

    /** Geri uçuşta taban başlığı izler: kaydırma sürerken de varış noktası tam başlığın yeridir. */
    function follow() {
      const a = hero!.getBoundingClientRect();
      Object.assign(flier!.style, { left: `${a.left}px`, top: `${a.top}px` });
    }

    /** Ekranda o an nerede duruyorsa oradan `to`ya uçar. */
    function fly(to: string, done: (id: number) => void) {
      const id = ++flightId;
      const from = flier!.style.transform;
      flier!.style.transform = to;
      flight = flier!.animate([{ transform: from }, { transform: to }], FLIGHT);
      // Kaydırma olmasa da her karede izle (taban yalnız geri uçuşta değişir).
      const tick = () => {
        if (state !== "undocking" || id !== flightId) return;
        follow();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      flight.finished.then(
        () => {
          if (id === flightId) done(id);
        },
        () => {},
      ); // iptal: yeni uçuş devraldı
    }

    /** Dururken: kopyayı başlığın tam yerine koyar, köşe ya da başlık hâlinde. */
    function placeAtHero(atCorner: boolean) {
      const a = hero!.getBoundingClientRect();
      const b = target!.getBoundingClientRect();
      Object.assign(flier!.style, {
        left: `${a.left}px`,
        top: `${a.top}px`,
        width: `${a.width}px`,
      });
      corner = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})`;
      flier!.style.transform = atCorner ? corner : "none";
    }

    function dock() {
      if (state === "docking" || state === "docked") return;
      if (reduce.matches || target!.getBoundingClientRect().width === 0) return set("docked");
      if (state === "visible") placeAtHero(false);
      else rebase();
      set("docking");
      // Önce alttaki köşe markasını görünür yap, iki kare boyunca çizilip birleşsin, sonra üstteki kopyayı gizle.
      fly(corner, (id) => {
        void cornerReady().then(() => {
          if (id !== flightId) return;
          root.dataset.heroBrand = "docked";
          requestAnimationFrame(() => {
            if (id !== flightId) return;
            requestAnimationFrame(() => {
              if (id === flightId) set("docked");
            });
          });
        });
      });
    }

    function undock() {
      if (state === "visible" || state === "undocking") return;
      if (reduce.matches || target!.getBoundingClientRect().width === 0) return set("visible");
      if (state === "docked") placeAtHero(true);
      else rebase();
      set("undocking");
      fly("none", () => set("visible"));
    }

    let frame = 0;
    function update() {
      frame = 0;
      if (state === "visible") lastHero = hero!.getBoundingClientRect();
      if (state === "undocking") follow();
      if (window.scrollY > DOCK_AT) dock();
      else if (window.scrollY < UNDOCK_AT) undock();
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    if (arriving) {
      placeAtHero(true);
      set("undocking");
      fly("none", () => set("visible"));
    } else update();
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      // Köşe boşken ayrılıyorsa (başlık ya da uçuş ekranda) yazı köşeye uçarak devreder.
      // Dururken son kaydedilen yer: ayrılış anında yeni sayfa DOM'a girmiş, başlığı itmiş olabilir.
      // Uçuştaki kopya sabit konumludur, canlı ölçülür.
      const from = state === "visible" ? lastHero : flier.getBoundingClientRect();
      const image = [...(state === "visible" ? hero : flier).querySelectorAll("img")].find(
        (img) => img.offsetWidth > 0,
      );
      const leaving = state !== "docked" && !reduce.matches && from.width > 0;
      flightId++;
      cancelAnimationFrame(frame);
      flight?.cancel();
      window.removeEventListener("scroll", schedule);
      delete header.dataset.heroBrand;
      delete root.dataset.heroBrand;
      flier.removeAttribute("style");
      if (leaving) handoffToCorner(from, image, target);
    };
  }, []);

  const images = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/marketplace-light.svg"
        alt=""
        width={480}
        height={77}
        draggable={false}
        className={`${styles.word} ${styles.light}`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/marketplace-dark.svg"
        alt=""
        width={480}
        height={77}
        draggable={false}
        className={`${styles.word} ${styles.dark}`}
      />
    </>
  );

  return (
    <header ref={headerRef} className={styles.header} data-hero-brand="visible">
      <h1 className={styles.title}>
        <span className="visually_hidden">Marketplace</span>
        <span ref={heroRef} className={styles.mask} aria-hidden>
          {images}
        </span>
      </h1>
      <span ref={flierRef} className={styles.flier} aria-hidden>
        {images}
      </span>
    </header>
  );
}
