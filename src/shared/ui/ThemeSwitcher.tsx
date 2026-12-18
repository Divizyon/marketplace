"use client";

import { useEffect, useId, useRef, useSyncExternalStore, type KeyboardEvent } from "react";
import cycle from "./ThemeCycle.module.css";
import styles from "./segmented.module.css";
import { THEME_STORAGE_KEY } from "./theme";
import { runThemeSplash } from "./theme-splash";

type ThemeChoice = "system" | "light" | "dark";

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Sistem" },
  { value: "light", label: "Açık" },
  { value: "dark", label: "Koyu" },
];

const THEME_EVENT = "marketplace-theme-change";

function readChoice(): ThemeChoice {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : "system";
}

function subscribe(onChange: () => void) {
  // Sayfada birden fazla seçici olabilir (Profilim menüsü, alt bilgi); hepsi aynı seçimi gösterir.
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // localStorage kapalıysa tema yalnızca bu sayfada uygulanır.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

const KEY_STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * Tema seçici: Sistem / Açık / Koyu (DESIGN.md · Tema). Radyo grubu klavye düzeniyle çalışır:
 * Tab grubun seçili seçeneğine gelir, oklar ve Home/End seçimi değiştirip odağı taşır.
 */
export function ThemeSwitcher({ className }: { className?: string }) {
  // Sunucuda seçim bilinmez; "Sistem" gösterilir, istemcide gerçek seçimle güncellenir.
  const choice = useSyncExternalStore(subscribe, readChoice, () => "system" as ThemeChoice);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = OPTIONS.findIndex((o) => o.value === choice);
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = OPTIONS.length - 1;
    else if (event.key in KEY_STEP)
      next = (current + KEY_STEP[event.key] + OPTIONS.length) % OPTIONS.length;
    else return;
    event.preventDefault();
    applyTheme(OPTIONS[next].value);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label="Tema"
      className={[styles.segmented, className].filter(Boolean).join(" ")}
      onKeyDown={onKeyDown}
    >
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={choice === o.value}
          tabIndex={choice === o.value ? 0 : -1}
          className={styles.option}
          onClick={() => applyTheme(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const CYCLE_NEXT: Record<ThemeChoice, ThemeChoice> = { light: "dark", dark: "system", system: "light" };
const CYCLE_LABEL = { light: "Açık", dark: "Koyu", system: "Sistem" };

const ICON_SIZE = 24;
const CX = ICON_SIZE / 2;
const CY = ICON_SIZE / 2;
const DISC_R_SUN = ICON_SIZE * 0.24;
const DISC_R_MOON = ICON_SIZE * 0.36;
// --duration-theme-icon ile aynı değer: güneş ↔ ay ve monitör geçişleri aynı hızda akar.
const THEME_ICON_MS = 720;
const MON_CY = 10.25;
const MON_W_OUT = 18.9;
const MON_H_OUT = 13.4;
const MON_RX_OUT = 2.95;
const MON_STROKE = 1.9;
const MON_NECK_Y2 = 19.5;
const MON_BASE_HALF_W = 3.5;
const MON_TILT_DEG = 20;
const RAY_ANGLES = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
const CRATERS = [
  // Ekran koordinatında hilalin sol-alt göbeği; grup 180° döndüğünden yerel koordinatlar merkeze göre simetriktir.
  { x: 14.6, y: 8.8, r: 1.45, start: 0.56, end: 0.88 },
  { x: 16.8, y: 12.2, r: 1.05, start: 0.62, end: 0.94 },
  { x: 11.4, y: 7.0, r: 0.85, start: 0.68, end: 1.0 },
] as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** cubic-bezier(0.45, 0, 0.55, 1) — simetrik yumuşak giriş/çıkış (THEME_TOGGLE_RULE §2). */
function easeTheme(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 10; i++) {
    const u = (lo + hi) * 0.5;
    const inv = 1 - u;
    const x = 3 * inv * inv * u * 0.45 + 3 * inv * u * u * 0.55 + u * u * u;
    if (x < t) lo = u;
    else hi = u;
  }
  const u = (lo + hi) * 0.5;
  const inv = 1 - u;
  return 3 * inv * u * u + u * u * u;
}

function resolveEffectiveTheme(choice: ThemeChoice): "light" | "dark" {
  if (choice !== "system") return choice;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** İki tam dairesel yayla güneş diskinden hilale dönüşen SVG yolu (THEME_TOGGLE_RULE §2). */
function buildCelestialPath(radius: number, biteT: number): string {
  const r2 = radius * 0.84;
  const d = lerp(radius + r2, radius * 0.62, biteT);
  if (biteT <= 0.001 || d >= radius + r2 - 0.01) {
    const x0 = (CX - radius).toFixed(3);
    const x1 = (CX + radius).toFixed(3);
    const r = radius.toFixed(3);
    const cy = CY.toFixed(3);
    return `M ${x0} ${cy} A ${r} ${r} 0 1 0 ${x1} ${cy} A ${r} ${r} 0 1 0 ${x0} ${cy} Z`;
  }
  // Yerel 135° yönü, 180° saat yönü dönüşünden sonra sağ-üst ısırık olur.
  const ux = -Math.SQRT1_2;
  const uy = Math.SQRT1_2;
  const px = -uy;
  const py = ux;
  const a = (radius * radius - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, radius * radius - a * a));
  const mx = CX + a * ux;
  const my = CY + a * uy;
  const i1x = (mx + h * px).toFixed(3);
  const i1y = (my + h * py).toFixed(3);
  const i2x = (mx - h * px).toFixed(3);
  const i2y = (my - h * py).toFixed(3);
  const largeOuter = a > 0 ? 1 : 0;
  const largeInner = d - a < 0 ? 1 : 0;
  const r1s = radius.toFixed(3);
  const r2s = r2.toFixed(3);
  return `M ${i1x} ${i1y} A ${r1s} ${r1s} 0 ${largeOuter} 1 ${i2x} ${i2y} A ${r2s} ${r2s} 0 ${largeInner} 0 ${i1x} ${i1y} Z`;
}

type IconState = {
  sun: number;
  moon: number;
  spin: number;
  mon: number;
};

function restStateFor(choice: ThemeChoice): IconState {
  if (choice === "light") return { sun: 1, moon: 0, spin: 0, mon: 0 };
  if (choice === "dark") return { sun: 0, moon: 1, spin: 180, mon: 0 };
  return { sun: 0, moon: 0, spin: 0, mon: 1 };
}

type CycleDomRefs = {
  celestialSpin: SVGGElement | null;
  celestialBody: SVGGElement | null;
  raysGroup: SVGGElement | null;
  rays: (SVGLineElement | null)[];
  basePath: SVGPathElement | null;
  moonPath: SVGPathElement | null;
  craters: (SVGCircleElement | null)[];
  craterHalos: (SVGCircleElement | null)[];
  monitorWrap: SVGGElement | null;
  monitorTint: SVGPathElement | null;
  monitorRect: SVGRectElement | null;
  monitorNeck: SVGLineElement | null;
  monitorBase: SVGLineElement | null;
};

function paintCycleIcon(dom: CycleDomRefs, s: IconState, craterFocus: boolean) {
  const sunT = clamp01(s.sun);
  const moonT = clamp01(s.moon);
  const monT = clamp01(s.mon);
  const showMonitor = monT > 0.001;

  if (dom.celestialSpin) {
    dom.celestialSpin.setAttribute(
      "transform",
      Math.abs(s.spin) < 0.01 ? "" : `rotate(${s.spin.toFixed(2)} ${CX} ${CY})`,
    );
  }
  if (dom.celestialBody) {
    dom.celestialBody.style.opacity = showMonitor ? "0" : "1";
  }
  if (dom.monitorWrap) {
    dom.monitorWrap.style.opacity = showMonitor ? "1" : "0";
    if (!showMonitor) dom.monitorWrap.setAttribute("transform", "");
  }

  // Güneş ↔ Ay iç geometri: daire merkezinden (r = DISC_R_SUN) ışınlar veya hilal türetilir.
  const growT = smoothstep(0, 0.34, moonT);
  const discR = lerp(DISC_R_SUN, DISC_R_MOON, growT);
  const biteT = smoothstep(0.32, 0.86, moonT);

  if (!showMonitor) {
    const pathD = buildCelestialPath(discR, biteT);
    if (dom.basePath) dom.basePath.setAttribute("d", pathD);
    if (dom.moonPath) {
      dom.moonPath.setAttribute("d", pathD);
      dom.moonPath.style.opacity = biteT.toFixed(4);
    }

    for (let i = 0; i < CRATERS.length; i++) {
      const c = CRATERS[i];
      const t = smoothstep(c.start, c.end, moonT);
      const dot = dom.craters[i];
      const halo = dom.craterHalos[i];
      if (dot) {
        const op = craterFocus ? 0.36 * smoothstep(0, 0.45, t) : 0.36 * t;
        const r = craterFocus ? c.r * lerp(1.45, 1, t) : c.r;
        const blur = craterFocus ? (1 - t) * 1.35 : 0;
        dot.setAttribute("r", r.toFixed(2));
        dot.style.opacity = op.toFixed(4);
        dot.style.filter = op > 0.005 && blur > 0.03 ? `blur(${blur.toFixed(2)}px)` : "";
      }
      if (halo) {
        const hOp = craterFocus ? 0.22 * Math.sin(Math.PI * t) : 0;
        const hR = c.r * lerp(1.9, 1.15, t);
        halo.setAttribute("r", hR.toFixed(2));
        halo.style.opacity = hOp > 0.002 ? hOp.toFixed(4) : "0";
      }
    }
  }

  // 8 güneş ışını: daire diskinin altından dışa uzar ya da içine çekilir.
  const rayFade = smoothstep(0, 0.42, sunT);
  if (dom.raysGroup) {
    dom.raysGroup.style.opacity = rayFade > 0.002 ? rayFade.toFixed(4) : "0";
  }
  if (rayFade > 0.002) {
    const rIn = lerp(discR * 0.85, ICON_SIZE * 0.34, sunT);
    const rOut = lerp(discR, ICON_SIZE * 0.45, sunT);
    for (let i = 0; i < RAY_ANGLES.length; i++) {
      const line = dom.rays[i];
      if (!line) continue;
      const cos = Math.cos(RAY_ANGLES[i]);
      const sin = Math.sin(RAY_ANGLES[i]);
      line.setAttribute("x1", (CX + cos * rIn).toFixed(2));
      line.setAttribute("y1", (CY + sin * rIn).toFixed(2));
      line.setAttribute("x2", (CX + cos * rOut).toFixed(2));
      line.setAttribute("y2", (CY + sin * rOut).toFixed(2));
    }
  }

  // Monitör ↔ katı daire diski (monT = 0 iken r = DISC_R_SUN tam daire, monT = 1 iken monitör + ayak).
  if (showMonitor) {
    // Önce katı daire simetrik halka gibi içten açılır; ardından genişleyip köşeleri monitöre oturur.
    const holeT = smoothstep(0.06, 0.74, monT);
    const aspectT = smoothstep(0.14, 0.92, monT);
    const cornerT = smoothstep(0.32, 0.96, monT);
    const cy = lerp(CY, MON_CY, aspectT);
    const wOut = lerp(DISC_R_SUN * 2, MON_W_OUT, aspectT);
    const hOut = lerp(DISC_R_SUN * 2, MON_H_OUT, aspectT);
    const sw = lerp(DISC_R_SUN, MON_STROKE, holeT);
    const w = Math.max(0.1, wOut - sw);
    const h = Math.max(0.1, hOut - sw);
    const rxOut = lerp(hOut * 0.5, MON_RX_OUT, cornerT);
    const rx = Math.max(0, Math.min(w * 0.5, h * 0.5, rxOut - sw * 0.5));
    const x = CX - w * 0.5;
    const y = cy - h * 0.5;
    const fillOp = 1 - smoothstep(0.02, 0.16, holeT);

    // Yuvarlatılmış dikdörtgen aşamasında hafif eğim: dairede (0.14) ve monitör boyutu tamamlandığında (0.92) 0° (sıfır hızla oturur).
    const tiltU = clamp01((monT - 0.14) / (0.92 - 0.14));
    const tiltSin = Math.sin(Math.PI * tiltU);
    const monTilt = MON_TILT_DEG * tiltSin * tiltSin;
    if (dom.monitorWrap) {
      dom.monitorWrap.setAttribute(
        "transform",
        monTilt < 0.01 ? "" : `rotate(${monTilt.toFixed(2)} ${CX} ${cy.toFixed(2)})`,
      );
    }

    if (dom.monitorRect) {
      dom.monitorRect.setAttribute("x", x.toFixed(2));
      dom.monitorRect.setAttribute("y", y.toFixed(2));
      dom.monitorRect.setAttribute("width", w.toFixed(2));
      dom.monitorRect.setAttribute("height", h.toFixed(2));
      dom.monitorRect.setAttribute("rx", rx.toFixed(2));
      dom.monitorRect.setAttribute("stroke-width", sw.toFixed(2));
      dom.monitorRect.setAttribute("fill-opacity", fillOp.toFixed(4));
    }

    // Ayak, ekran çerçevesi oluştuktan sonra alt kenardan gövdeyle birleşik uzar; çıkışta ilk toplanır.
    const screenBottom = cy + h * 0.5;
    const neckT = smoothstep(0.54, 0.9, monT);
    const baseT = smoothstep(0.62, 0.98, monT);
    const neckEndY = lerp(screenBottom, MON_NECK_Y2, neckT);
    const neckOp = smoothstep(0.54, 0.66, monT);
    const baseHalfW = lerp(0, MON_BASE_HALF_W, baseT);
    const baseOp = smoothstep(0.62, 0.74, monT);

    if (dom.monitorNeck) {
      dom.monitorNeck.setAttribute("y1", screenBottom.toFixed(2));
      dom.monitorNeck.setAttribute("y2", neckEndY.toFixed(2));
      dom.monitorNeck.style.opacity = neckOp > 0.002 ? neckOp.toFixed(4) : "0";
    }
    if (dom.monitorBase) {
      dom.monitorBase.setAttribute("x1", (CX - baseHalfW).toFixed(2));
      dom.monitorBase.setAttribute("x2", (CX + baseHalfW).toFixed(2));
      dom.monitorBase.setAttribute("y1", neckEndY.toFixed(2));
      dom.monitorBase.setAttribute("y2", neckEndY.toFixed(2));
      dom.monitorBase.style.opacity = baseOp > 0.002 ? baseOp.toFixed(4) : "0";
    }

    const tintOp = 0.22 * smoothstep(0.7, 0.98, monT);
    if (dom.monitorTint) {
      dom.monitorTint.style.opacity = tintOp > 0.002 ? tintOp.toFixed(4) : "0";
      if (tintOp > 0.002) {
        const inset = sw * 0.25;
        const lx = x + inset;
        const ty = y + inset;
        const by = y + h - inset;
        const ir = Math.max(0, Math.min(rx - inset * 0.5, (by - ty) * 0.5, CX - lx));
        dom.monitorTint.setAttribute(
          "d",
          `M ${lx.toFixed(2)} ${(ty + ir).toFixed(2)} A ${ir.toFixed(2)} ${ir.toFixed(2)} 0 0 1 ${(lx + ir).toFixed(2)} ${ty.toFixed(2)} H ${CX} V ${by.toFixed(2)} H ${(lx + ir).toFixed(2)} A ${ir.toFixed(2)} ${ir.toFixed(2)} 0 0 1 ${lx.toFixed(2)} ${(by - ir).toFixed(2)} Z`,
        );
      }
    }
  }
}

/**
 * Tek düğmeli tema seçici (kenar çubuğunun altı): her basış Açık → Koyu → Sistem sırasıyla geçer.
 * İkon şimdiki seçimi gösterir (güneş, ay, monitör); geçişler ortak daire üzerinden kesintiye açıktır.
 */
export function ThemeCycle({ className }: { className?: string }) {
  const choice = useSyncExternalStore(subscribe, readChoice, () => "system" as ThemeChoice);
  const next = CYCLE_NEXT[choice];
  const gradId = useId();

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const domRef = useRef<CycleDomRefs>({
    celestialSpin: null,
    celestialBody: null,
    raysGroup: null,
    rays: [],
    basePath: null,
    moonPath: null,
    craters: [],
    craterHalos: [],
    monitorWrap: null,
    monitorTint: null,
    monitorRect: null,
    monitorNeck: null,
    monitorBase: null,
  });

  const animRef = useRef<
    IconState & {
      rafId: number;
      prevChoice: ThemeChoice | null;
    }
  >({
    ...restStateFor("system"),
    rafId: 0,
    prevChoice: null,
  });

  // Sistem modundayken işletim sistemi teması değişirse yalnızca sayfa dalga geçişi çalışır, monitör kıpırdamaz.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    function onSchemeChange() {
      if (readChoice() !== "system") return;
      runThemeSplash(() => {}, buttonRef.current);
    }
    mq.addEventListener("change", onSchemeChange);
    return () => mq.removeEventListener("change", onSchemeChange);
  }, []);

  // Seçim değiştiğinde ikonu bulunduğu noktadan hedefe kesintisiz geçir (boşta sıfır maliyet).
  useEffect(() => {
    const state = animRef.current;
    const dom = domRef.current;

    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }

    // İlk yüklemede animasyon oynatma; doğrudan son hale otur.
    if (state.prevChoice === null || prefersReducedMotion()) {
      const changed = state.prevChoice !== null && state.prevChoice !== choice;
      const rest = restStateFor(choice);
      state.sun = rest.sun;
      state.moon = rest.moon;
      state.spin = rest.spin;
      state.mon = rest.mon;
      state.prevChoice = choice;
      paintCycleIcon(dom, state, false);
      // Azaltılmış harekette şekil dönüşümü yok; yalnızca 150ms opaklık geçişi.
      if (changed && typeof svgRef.current?.animate === "function") {
        svgRef.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "linear" });
      }
      return;
    }

    if (state.prevChoice === choice) return;

    const start: IconState = {
      sun: state.sun,
      moon: state.moon,
      spin: state.spin,
      mon: state.mon,
    };
    const target = restStateFor(choice);
    state.prevChoice = choice;

    const directCelestial = start.mon <= 0.001 && target.mon <= 0.001;
    const t0 = performance.now();

    if (directCelestial) {
      const startP = start.moon > 0.001 ? start.moon : (1 - start.sun) * 0.34;
      const targetP = choice === "dark" ? 1 : 0;
      const duration = Math.max(180, THEME_ICON_MS * Math.abs(targetP - startP));

      function stepCelestial(now: number) {
        const raw = clamp01((now - t0) / duration);
        const eased = easeTheme(raw);
        const p = lerp(startP, targetP, eased);
        state.sun = 1 - smoothstep(0, 0.34, p);
        state.moon = p;
        state.spin = lerp(start.spin, target.spin, eased);
        state.mon = 0;
        paintCycleIcon(dom, state, true);

        if (raw < 1) {
          state.rafId = requestAnimationFrame(stepCelestial);
        } else {
          state.sun = target.sun;
          state.moon = target.moon;
          state.spin = target.spin;
          state.mon = 0;
          state.rafId = 0;
          paintCycleIcon(dom, state, false);
        }
      }

      state.rafId = requestAnimationFrame(stepCelestial);
    } else {
      // Sistem (monitör) geçişi: ortak katı daire üzerinden şekil dönüşümü (eğim monT'ye bağlı, bulanıklık yok).
      const toSystem = target.mon === 1;
      const dOut = toSystem
        ? Math.max(start.sun, start.moon)
        : Math.max(start.mon, choice === "light" ? start.moon : start.sun);
      const dIn = toSystem ? 1 - start.mon : 1 - (choice === "light" ? start.sun : start.moon);
      const wOut = toSystem ? (start.moon >= start.sun ? 0.88 : 0.76) : choice === "light" ? 1.16 : 1.08;
      const wIn = toSystem ? 1.12 : choice === "light" ? 0.84 : 0.92;
      const totalWeighted = dOut * wOut + dIn * wIn;
      const split = totalWeighted > 0.001 ? (dOut * wOut) / totalWeighted : 0;
      // Sistem → Açık geçişinde daire kapanırken ışınlar hafifçe bindirerek tek akışta açılır.
      const overlap =
        !toSystem && choice === "light" && dOut > 0.05 && dIn > 0.05
          ? 0.04 * Math.min(split, 1 - split) / 0.42
          : 0;
      const duration = Math.max(180, THEME_ICON_MS * Math.min(1, (dOut + dIn) * 0.5));
      // Ay ↔ Sistem arasında gövde dönmez; monitör örtülüyken açıyı hedefe sabit tutarız.
      const holdSpin = toSystem ? start.spin : choice === "dark" ? 180 : 0;

      function stepSystem(now: number) {
        const raw = clamp01((now - t0) / duration);
        const u = easeTheme(raw);
        const p1 = split > 0.001 ? clamp01(u / split) : 1;
        const p2Start = Math.max(0, split - overlap);
        const p2 = 1 - p2Start > 0.001 ? clamp01((u - p2Start) / (1 - p2Start)) : 1;

        if (toSystem) {
          state.sun = lerp(start.sun, 0, p1);
          state.moon = lerp(start.moon, 0, p1);
          state.mon = lerp(start.mon, 1, p2);
        } else if (choice === "light") {
          state.mon = lerp(start.mon, 0, p1);
          state.moon = lerp(start.moon, 0, p1);
          state.sun = lerp(start.sun, 1, p2);
        } else {
          state.mon = lerp(start.mon, 0, p1);
          state.sun = lerp(start.sun, 0, p1);
          state.moon = lerp(start.moon, 1, p2);
        }
        state.spin = holdSpin;
        paintCycleIcon(dom, state, false);

        if (raw < 1) {
          state.rafId = requestAnimationFrame(stepSystem);
        } else {
          state.sun = target.sun;
          state.moon = target.moon;
          state.spin = target.spin;
          state.mon = target.mon;
          state.rafId = 0;
          paintCycleIcon(dom, state, false);
        }
      }

      state.rafId = requestAnimationFrame(stepSystem);
    }

    return () => {
      if (state.rafId) {
        cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
    };
  }, [choice]);

  function onClick() {
    const resolvedBefore = resolveEffectiveTheme(choice);
    const resolvedAfter = resolveEffectiveTheme(next);
    // Sayfa yalnızca görünen açık/koyu tema gerçekten değiştiğinde dalga geçişi yapar.
    if (resolvedBefore !== resolvedAfter) {
      runThemeSplash(() => applyTheme(next), buttonRef.current);
    } else {
      applyTheme(next);
    }
  }

  // Sunucu/ilk çizim için durağan başlangıç değerleri (SSR uyumlu).
  const initialRest = restStateFor(choice);
  const initialDiscR = initialRest.moon === 1 ? DISC_R_MOON : DISC_R_SUN;
  const initialPath = buildCelestialPath(initialDiscR, initialRest.moon);

  return (
    <button
      ref={buttonRef}
      type="button"
      className={[cycle.button, className].filter(Boolean).join(" ")}
      aria-label={`Tema: ${CYCLE_LABEL[choice]}. ${CYCLE_LABEL[next]} temaya geç`}
      title={`Tema: ${CYCLE_LABEL[choice]}`}
      onClick={onClick}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        aria-hidden="true"
        className={cycle.icon}
      >
        <defs>
          {/* Grup 180° döndüğünde sol-üstten sağ-alta yumuşak ay gradyanı verir. */}
          <linearGradient id={gradId} x1="85%" y1="85%" x2="15%" y2="15%">
            <stop offset="0%" stopColor="var(--theme-moon-start)" />
            <stop offset="100%" stopColor="var(--theme-moon-end)" />
          </linearGradient>
        </defs>

        {/* Güneş ↔ Ay katmanı */}
        <g
          ref={(el) => {
            domRef.current.celestialSpin = el;
          }}
          transform={initialRest.spin === 180 ? `rotate(180 ${CX} ${CY})` : undefined}
        >
          {/* 8 güneş ışını */}
          <g
            ref={(el) => {
              domRef.current.raysGroup = el;
            }}
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            style={{ opacity: initialRest.sun === 1 ? 1 : 0 }}
          >
            {RAY_ANGLES.map((angle, i) => {
              const cos = Math.cos(angle);
              const sin = Math.sin(angle);
              return (
                <line
                  key={i}
                  ref={(el) => {
                    domRef.current.rays[i] = el;
                  }}
                  x1={(CX + cos * ICON_SIZE * 0.34).toFixed(2)}
                  y1={(CY + sin * ICON_SIZE * 0.34).toFixed(2)}
                  x2={(CX + cos * ICON_SIZE * 0.45).toFixed(2)}
                  y2={(CY + sin * ICON_SIZE * 0.45).toFixed(2)}
                />
              );
            })}
          </g>

          {/* Daire diski / hilal + kraterler */}
          <g
            ref={(el) => {
              domRef.current.celestialBody = el;
            }}
            style={{ opacity: initialRest.mon === 1 ? 0 : 1 }}
          >
            <path
              ref={(el) => {
                domRef.current.basePath = el;
              }}
              d={initialPath}
              fill="currentColor"
            />
            <path
              ref={(el) => {
                domRef.current.moonPath = el;
              }}
              d={initialPath}
              fill={`url(#${gradId})`}
              style={{ opacity: initialRest.moon }}
            />
            {CRATERS.map((c, i) => (
              <g key={i}>
                <circle
                  ref={(el) => {
                    domRef.current.craterHalos[i] = el;
                  }}
                  cx={c.x}
                  cy={c.y}
                  r={c.r * 1.15}
                  fill="none"
                  stroke="var(--theme-crater)"
                  strokeWidth="0.8"
                  style={{ opacity: 0 }}
                />
                <circle
                  ref={(el) => {
                    domRef.current.craters[i] = el;
                  }}
                  cx={c.x}
                  cy={c.y}
                  r={c.r}
                  fill="var(--theme-crater)"
                  style={{ opacity: initialRest.moon === 1 ? 0.36 : 0 }}
                />
              </g>
            ))}
          </g>
        </g>

        {/* Sistem (monitör ↔ katı daire) katmanı */}
        <g
          ref={(el) => {
            domRef.current.monitorWrap = el;
          }}
          style={{ opacity: initialRest.mon === 1 ? 1 : 0 }}
        >
          {/* Otomatik tema ipucu: ekranın sol yarısında hafif dolgu */}
          <path
            ref={(el) => {
              domRef.current.monitorTint = el;
            }}
            d="M 4 6.5 A 1.5 1.5 0 0 1 5.5 5 H 12 V 15.5 H 5.5 A 1.5 1.5 0 0 1 4 14 Z"
            fill="currentColor"
            style={{ opacity: 0.22 }}
          />
          <rect
            ref={(el) => {
              domRef.current.monitorRect = el;
            }}
            x="3.5"
            y="4.5"
            width="17"
            height="11.5"
            rx="2"
            fill="currentColor"
            fillOpacity="0"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            ref={(el) => {
              domRef.current.monitorNeck = el;
            }}
            x1="12"
            y1="16"
            x2="12"
            y2="19.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <line
            ref={(el) => {
              domRef.current.monitorBase = el;
            }}
            x1="8.5"
            y1="19.5"
            x2="15.5"
            y2="19.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </button>
  );
}
