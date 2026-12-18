/**
 * Tema geçişi üç evreli organik dalga yayılımı (DESIGN.md · §2 Tema · §7 Hareket).
 * Faz A (0..%14): yeni renk tema düğmesinin merkezinden organik damla olarak açılıp
 *   sol-alt köşeyi ve referans yayına kadar olan alanı boşluksuz doldurur.
 * Faz B (%14..%28): ön dalga sağ-üste ilerlerken arka cephe köşeden referans yayına
 *   doğru organik ters dalgayla büyüyerek sol-alt bölgeyi eski rengine döndürür.
 * Faz C (%28..%100): ön dalga ekranı süpürür, ardından referans çizgisi sol-alt köşeye
 *   geri dönüp yeni renkle kapatır.
 */

const DEFAULT_DURATION_MS = 860;
const ARC_STEPS = 40;
const KEYFRAME_COUNT = 50;
const ANCHOR_OFFSET = 36;
const DEFAULT_BUTTON_SIZE = 44;
const PHASE_A_END = 0.14;
const PHASE_B_END = 0.28;
const LEAD_SPREAD_END = 0.78;

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
};

let transitionGen = 0;
let activeTransition: ViewTransitionLike | null = null;
let activeAnimation: Animation | null = null;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutSine(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function readPageDurationMs(root: HTMLElement): number {
  const raw = getComputedStyle(root).getPropertyValue("--duration-theme-page").trim();
  if (raw.endsWith("ms")) {
    const ms = Number.parseFloat(raw);
    if (Number.isFinite(ms) && ms > 0) return ms;
  } else if (raw.endsWith("s")) {
    const sec = Number.parseFloat(raw);
    if (Number.isFinite(sec) && sec > 0) return sec * 1000;
  }
  return DEFAULT_DURATION_MS;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Tüm karelerde eşit köşe sayısına (80) sahip tek parça kapalı `polygon(...)` anahtar kareleri üretir.
 */
export function buildSplashKeyframes(
  width: number,
  height: number,
  originX: number,
  originY: number,
  buttonSize = DEFAULT_BUTTON_SIZE,
): Keyframe[] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const cx = originX;
  const cy = originY;
  const br = Math.max(1, buttonSize) / 2;

  // Kutupsal merkez sol-alt köşenin biraz dışında; iki uç x=0 ve y=h dışına taşar, r→0 köşeyi kapatır.
  const ox = -ANCHOR_OFFSET;
  const oy = h + ANCHOR_OFFSET;

  const thetaMinFull = -Math.PI / 2 - 0.12;
  const thetaMaxFull = 0.12;

  // Referans yayı yarı eksenleri: düğme ve kenar çubuğu alt satırının üstünde kavislenir.
  const rxRef = Math.max(cx - ox + br + 216, Math.min(w * 0.228, 332));
  const ryRef = Math.max(oy - cy + br + 68, Math.min(h * 0.18, 164));

  function refEllipse(theta: number): number {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return (rxRef * ryRef) / Math.hypot(ryRef * c, rxRef * s);
  }

  // Ön dalga hedef erişimi: eliptik taban + sağ-üst köşeye diyagonal itki.
  const rxMax = w * 1.05 + 115;
  const ryMax = h * 1.07 + 115;
  const diagDist = Math.hypot(w, h);
  const thetaDiag = Math.atan2(-(h + 40), w + 40);

  function targetReach(theta: number): number {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const rEll = Math.hypot(rxMax * c, ryMax * s);
    const dAng = theta - thetaDiag;
    const diagThrust = diagDist * 0.225 * Math.exp(-(dAng * dAng) / (2 * 0.44 * 0.44));
    return rEll + diagThrust;
  }

  const keyframes: Keyframe[] = [];
  const minDim = Math.min(w, h);
  const handoverAmp = minDim * 0.018;
  const isoBase = Math.max(br * 1.6, Math.min(ryRef * 0.62, 102));

  for (let f = 0; f <= KEYFRAME_COUNT; f++) {
    const t = f / KEYFRAME_COUNT;
    const leadPts: string[] = new Array(ARC_STEPS);
    const refPts: string[] = new Array(ARC_STEPS);

    if (f === 0) {
      // Başlangıç karesinde tüm köşeler düğme merkezinde sıfır yarıçapta toplanır.
      const p0 = `${cx.toFixed(1)}px ${cy.toFixed(1)}px`;
      leadPts.fill(p0);
      refPts.fill(p0);
    } else if (t <= PHASE_A_END) {
      // Faz A: düğme merkezinden çıkan organik damla referans yayına ve sol-alt köşeye dolar.
      const a = clamp01(t / PHASE_A_END);
      const aEased = lerp(a, easeOutCubic(a), 0.18);
      const shapeBlend = easeInOutSine(a);
      const waveRamp = smoothstep(0.12, 0.85, a);
      const blobWobbleAmp = Math.sin(Math.PI * a) * 8;
      // Damla sol ve alt kenarı aştıktan sonra arka yay ekran dışında (ox, oy) noktasına toplanır.
      const collapse = smoothstep(0.58, 0.98, a);

      let firstX = cx;
      let firstY = cy;
      let lastX = cx;
      let lastY = cy;

      for (let i = 0; i < ARC_STEPS; i++) {
        const u = i / (ARC_STEPS - 1);
        const th = lerp(thetaMinFull, thetaMaxFull, u);
        const c = Math.cos(th);
        const s = Math.sin(th);

        const leadWave =
          0.56 * Math.sin(u * Math.PI * 2.6 - t * 3.8 + 0.55) +
          0.3 * Math.sin(u * Math.PI * 4.7 + t * 2.5 - 0.85) +
          0.14 * Math.sin(u * Math.PI * 6.9 - t * 4.2 + 1.4);

        const rHand = refEllipse(th) + leadWave * handoverAmp * waveRamp;
        const hx = ox + rHand * c;
        const hy = oy + rHand * s;

        const dx = hx - cx;
        const dy = hy - cy;
        const dHand = Math.max(1, Math.hypot(dx, dy));
        const dEff = lerp(Math.min(dHand, isoBase), dHand, shapeBlend);
        const rFromBtn = Math.max(1, aEased * dEff + leadWave * blobWobbleAmp);
        const scale = rFromBtn / dHand;

        const lx = cx + dx * scale;
        const ly = cy + dy * scale;
        if (i === 0) {
          firstX = lx;
          firstY = ly;
        }
        if (i === ARC_STEPS - 1) {
          lastX = lx;
          lastY = ly;
        }
        leadPts[i] = `${lx.toFixed(1)}px ${ly.toFixed(1)}px`;
      }

      const r0 = Math.hypot(firstX - cx, firstY - cy);
      const r1 = Math.hypot(lastX - cx, lastY - cy);
      const phi0Raw = Math.atan2(firstY - cy, firstX - cx);
      const phi1 = Math.atan2(lastY - cy, lastX - cx);
      const phi0 = phi0Raw <= phi1 ? phi0Raw + Math.PI * 2 : phi0Raw;

      for (let i = 0; i < ARC_STEPS; i++) {
        const u = i / (ARC_STEPS - 1);
        const backAng = lerp(phi0, phi1, u);
        const backWave =
          Math.sin(u * Math.PI) *
          (0.65 * Math.sin(u * Math.PI * 3.0 + t * 14.0) +
            0.35 * Math.sin(u * Math.PI * 5.0 - t * 11.0)) *
          blobWobbleAmp *
          0.6;
        const rBack = Math.max(1, lerp(r0, r1, u) + backWave);
        const bx = cx + rBack * Math.cos(backAng);
        const by = cy + rBack * Math.sin(backAng);
        const rx = lerp(bx, ox, collapse);
        const ry = lerp(by, oy, collapse);
        refPts[ARC_STEPS - 1 - i] = `${rx.toFixed(1)}px ${ry.toFixed(1)}px`;
      }
    } else {
      // Faz B (%14..%28): ön dalga hız sıçraması olmadan ana yayılıma geçer, arka cephe
      // köşeden referans yayına organik ters dalgayla çıkar.
      // Faz C (%28..%100): mevcut ana yayılım ve sol-alt köşeye dönüş davranışı aynen korunur.
      const tl = clamp01((t - PHASE_A_END) / (LEAD_SPREAD_END - PHASE_A_END));
      const mainCurve = 1 - Math.pow(1 - tl, 2.05);
      // İlk %32'de Faz A çıkış hızıyla uyumlu yumuşak hızlanma, sonrasında aynı ana eğri.
      const leadBase = lerp(tl * (0.9 + 0.6 * tl), mainCurve, smoothstep(0, 0.32, tl));
      const leadAmp =
        handoverAmp * (1 - tl) + Math.sin(Math.PI * Math.pow(tl, 0.74)) * minDim * 0.125;

      const inPhaseB = t <= PHASE_B_END;
      const tb = clamp01((t - PHASE_A_END) / (PHASE_B_END - PHASE_A_END));
      const recedeP = easeInOutSine(tb);
      const tr = clamp01((t - PHASE_B_END) / (1 - PHASE_B_END));
      const revP = lerp(easeInOutSine(tr), easeInOutCubic(tr), 0.3);
      const settleAmp = Math.sin(Math.PI * clamp01(t / 0.29)) * 8;
      const refAmp = inPhaseB
        ? Math.sin(Math.PI * tb) * 28 + settleAmp * tb
        : (Math.sin(Math.PI * tr) * 28 + settleAmp) * (1 - revP * 0.78);

      for (let i = 0; i < ARC_STEPS; i++) {
        const u = i / (ARC_STEPS - 1);
        const th = lerp(thetaMinFull, thetaMaxFull, u);
        const c = Math.cos(th);
        const s = Math.sin(th);

        const rRefAnchor = refEllipse(th);
        const rTarget = targetReach(th);

        const refWave =
          0.62 * Math.sin(u * Math.PI * 2.5 + t * 2.9 + 0.4) +
          0.26 * Math.sin(u * Math.PI * 4.6 - t * 2.2 + 1.1) +
          0.12 * Math.sin(u * Math.PI * 6.8 + t * 3.1);

        const rRefRaw = inPhaseB
          ? rRefAnchor * recedeP + refWave * refAmp
          : rRefAnchor * (1 - revP) + refWave * refAmp;

        // Sağ-üst diyagonal önden gider.
        const diagFactor = Math.exp(-Math.pow((u - 0.55) / 0.35, 2));
        const directionalSurge = diagFactor * Math.sin(tl * Math.PI) * 0.075;
        const leadP = clamp01(leadBase + directionalSurge);

        const leadWave =
          0.56 * Math.sin(u * Math.PI * 2.6 - t * 3.8 + 0.55) +
          0.3 * Math.sin(u * Math.PI * 4.7 + t * 2.5 - 0.85) +
          0.14 * Math.sin(u * Math.PI * 6.9 - t * 4.2 + 1.4);

        let rLead = lerp(rRefAnchor, rTarget, leadP) + leadWave * leadAmp;

        // Her ışında kendiyle kesişmeyen basit çokgen korunur.
        const rRef = Math.max(0, Math.min(rRefRaw, rLead - 1.5));
        if (rLead < rRef + 1.5) rLead = rRef + 1.5;

        leadPts[i] = `${(ox + rLead * c).toFixed(1)}px ${(oy + rLead * s).toFixed(1)}px`;
        refPts[ARC_STEPS - 1 - i] = `${(ox + rRef * c).toFixed(1)}px ${(oy + rRef * s).toFixed(1)}px`;
      }
    }

    keyframes.push({
      offset: t,
      clipPath: `polygon(${leadPts.join(",")},${refPts.join(",")})`,
    });
  }

  return keyframes;
}

/**
 * Görünen tema değiştiğinde View Transitions + WAAPI ile dalga geçişini oynatır.
 * Destek yoksa anında geçer; azaltılmış harekette yalnızca CSS'teki 150ms opaklık geçişi çalışır;
 * geçiş sırasında yeni tıklama gelirse önceki geçişi güvenle sonlandırıp yenisini başlatır.
 */
export function runThemeSplash(onApply: () => void, sourceEl?: Element | null) {
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => ViewTransitionLike;
  };
  if (typeof doc.startViewTransition !== "function") {
    onApply();
    return;
  }

  const gen = ++transitionGen;
  if (activeAnimation) {
    activeAnimation.cancel();
    activeAnimation = null;
  }
  if (activeTransition?.skipTransition) {
    try {
      activeTransition.skipTransition();
    } catch {
      // Önceki geçiş zaten tamamlanmışsa sessizce devam et.
    }
    activeTransition = null;
  }

  const root = document.documentElement;
  const reduced = prefersReducedMotion();
  const rect = sourceEl?.getBoundingClientRect();
  const originX = rect && rect.width > 0 ? rect.left + rect.width / 2 : 38;
  const originY = rect && rect.height > 0 ? rect.top + rect.height / 2 : window.innerHeight - 38;
  const buttonSize =
    rect && rect.width > 0 ? Math.max(rect.width, rect.height) : DEFAULT_BUTTON_SIZE;

  root.dataset.themeTransition = "1";
  const vt = doc.startViewTransition(onApply);
  activeTransition = vt;

  if (!reduced && typeof root.animate === "function") {
    const duration = readPageDurationMs(root);
    const keyframes = buildSplashKeyframes(
      window.innerWidth,
      window.innerHeight,
      originX,
      originY,
      buttonSize,
    );
    vt.ready
      .then(() => {
        if (transitionGen !== gen) return;
        activeAnimation = root.animate(keyframes, {
          duration,
          easing: "linear",
          pseudoElement: "::view-transition-new(root)",
          fill: "both",
        });
      })
      .catch(() => {
        // Geçiş yeni tıklamayla kesildiyse hata üretme.
      });
  } else {
    vt.ready.catch(() => {});
  }

  vt.finished
    .catch(() => {})
    .finally(() => {
      if (transitionGen === gen) {
        activeTransition = null;
        activeAnimation = null;
        delete root.dataset.themeTransition;
      }
    });
}
