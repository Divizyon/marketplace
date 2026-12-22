"use client";

import Link from "next/link";
import {
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { buttonClass } from "@/shared/ui/Button";
import { RobotAvatar } from "./RobotAvatar";
import styles from "./MemberPreview.module.css";

/** Fareyle üzerine gelince açılma ve ayrılınca kapanma gecikmesi (tasarımcı kararı, 17 Ara). */
export const PREVIEW_OPEN_DELAY_MS = 300;
export const PREVIEW_CLOSE_DELAY_MS = 150;
export const PROFILE_LINK_TEXT = "Profili gör";

/** Kartın ekran kenarına en az uzaklığı. */
const EDGE_GAP_PX = 8;

/**
 * Basıştan sonra gelen odağın "fare ya da dokunma odağı" sayıldığı en uzun süre. İşaret normalde
 * basışın `click`'inde sıfırlanır (dokunmada odak `click`'ten hemen önce gelir); `click` hiç gelmezse
 * (sürükleme) bu süre sonunda sıfırlanır, sonraki klavye odağı kartı yine açar.
 */
const POINTER_FOCUS_WINDOW_MS = 1000;

type AvatarProps = {
  /** İmzalı fotoğraf adresi; yoksa ya da yüklenemezse robot ya da baş harfler çizilir. */
  src: string | null;
  /** Biliniyorsa fotoğrafın yedeği robottur (T-197); yoksa `initials` çizilir. */
  user_id?: string | null;
  initials?: string;
  /** Baş harf zemininin oranı (DESIGN.md · Avatar ve katılımcı). */
  avatar_mix?: string;
  className?: string;
};

/**
 * Ekip üyesi avatarı (T-114 · AC-7.1.4): fotoğraf varsa fotoğraf, yoksa robot; kimliği bilinmeyen
 * üyede baş harfler. İmzalı adresin süresi dolarsa ya da dosya silinmişse de yedeğe döner. Ad
 * yanında yazılı olduğu için süstür. Kapsayıcı sınıf daireyi verir (`overflow: hidden`).
 */
export function MemberAvatar({ src, user_id, initials, avatar_mix, className }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  return (
    <span
      className={className}
      aria-hidden="true"
      style={{ "--avatar-mix": avatar_mix } as CSSProperties}
    >
      {src && !failed ? (
        // İmzalı URL kısa ömürlü ve dış kaynaklı: next/image optimizasyonu kullanılmaz.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={styles.photo}
          data-testid="member-photo"
          onError={() => setFailed(true)}
        />
      ) : user_id ? (
        <RobotAvatar user_id={user_id} />
      ) : (
        initials
      )}
    </span>
  );
}

type PreviewProps = {
  href: string;
  name: string;
  headline: string | null;
  photo_url: string | null;
  user_id?: string;
  initials: string;
  avatar_mix: string;
  /** Satırın kapsayıcısı (avatar, ad bağlantısı ve rol); fare ve odak burada izlenir. */
  className?: string;
  children: ReactNode;
};

type Placement = { above: boolean; shift: number };

/**
 * Ürün detayındaki ekip üyesi önizleme kartı (T-114 · AC-7.1.4-02). Tasarımcı kararı (17 Ara):
 * DESIGN.md · Katılımcı popup'ı görünümü; 48px fotoğraf ya da robot, ad, başlık ve "Profili gör".
 *
 * - Fare: üzerine gelince 300ms sonra açılır, ayrılınca 150ms sonra kapanır; kartın üzerinde açık kalır.
 * - Klavye: odak satıra gelince hemen açılır; odak satırdan çıkınca kapanır.
 * - Esc: kart açıkken (fareyle ya da odakla açılmış) her zaman kapatır.
 * - Dokunmatik: kart açılmaz, dokunma ad bağlantısıyla doğrudan profile gider.
 * - Konum: satırın altında; altta yer yoksa üstünde. Yatayda ekran kenarına taşmaz.
 *
 * Yalnız profili açık üyede kullanılır; kapalı profil, hesapsız ve pasif üye "Ekip üyesi · rol" kalır
 * (karar görünümdedir, çağıran yalnız `profile_href` olan üyeyi sarar).
 */
export function MemberPreview({
  href,
  name,
  headline,
  photo_url,
  user_id,
  initials,
  avatar_mix,
  className,
  children,
}: PreviewProps) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<Placement>({ above: false, shift: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointer_pressed = useRef(false);
  const pointer_reset = useRef<(() => void) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const card_id = useId();

  function clearTimer() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }

  function schedule(next: boolean, delay: number) {
    clearTimer();
    timer.current = setTimeout(() => {
      timer.current = null;
      setOpen(next);
    }, delay);
  }

  useEffect(
    () => () => {
      clearTimer();
      pointer_reset.current?.();
    },
    [],
  );

  // Esc kart açıkken her yerde kapatır: fareyle açılan kartta odak satırda olmayabilir.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      clearTimer();
      // Odak karttaki bağlantıdaysa satırdaki ad bağlantısına döner; bu odak kartı yeniden açmaz.
      if (card.current?.contains(document.activeElement)) {
        pointer_pressed.current = true;
        root.current?.querySelector<HTMLAnchorElement>("a")?.focus();
        pointer_pressed.current = false;
      }
      setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !root.current || !card.current) return;
    const row = root.current.getBoundingClientRect();
    const height = card.current.offsetHeight;
    const width = card.current.offsetWidth;
    const below = window.innerHeight - row.bottom;
    const above = below < height + EDGE_GAP_PX && row.top > height + EDGE_GAP_PX;
    let shift = 0;
    const right = row.left + width;
    const max_right = document.documentElement.clientWidth - EDGE_GAP_PX;
    if (right > max_right) shift = max_right - right;
    if (row.left + shift < EDGE_GAP_PX) shift = EDGE_GAP_PX - row.left;
    setPlacement({ above, shift: Math.round(shift) });
  }, [open]);

  function onPointerEnter(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    schedule(true, PREVIEW_OPEN_DELAY_MS);
  }

  function onPointerLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    schedule(false, PREVIEW_CLOSE_DELAY_MS);
  }

  function onPointerDown() {
    // Dokunma ya da tıklamayla gelen odak kartı açmaz; yalnız klavye odağı açar. İşaret odak gelmese
    // de (odak vermeyen tıklama) sıfırlanır; yoksa sonraki ilk klavye odağı yok sayılırdı.
    pointer_reset.current?.();
    pointer_pressed.current = true;
    const reset = () => {
      clearTimeout(fallback);
      document.removeEventListener("click", on_click, true);
      pointer_pressed.current = false;
      pointer_reset.current = null;
    };
    // `click` anında odak çoktan gelmiştir; sıfırlama bir sonraki göreve bırakılır.
    const on_click = () => setTimeout(reset, 0);
    const fallback = setTimeout(reset, POINTER_FOCUS_WINDOW_MS);
    document.addEventListener("click", on_click, { capture: true, once: true });
    pointer_reset.current = reset;
  }

  function onFocus() {
    if (pointer_pressed.current) {
      pointer_pressed.current = false;
      return;
    }
    clearTimer();
    setOpen(true);
  }

  function onBlur(event: FocusEvent) {
    if (root.current?.contains(event.relatedTarget as Node | null)) return;
    clearTimer();
    setOpen(false);
  }

  return (
    <div
      ref={root}
      className={className}
      data-preview-open={open ? "" : undefined}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      {children}
      {open ? (
        <div
          ref={card}
          id={card_id}
          role="group"
          aria-label={name}
          className={placement.above ? `${styles.card} ${styles.above}` : styles.card}
          style={{ "--preview-shift": `${placement.shift}px` } as CSSProperties}
          data-testid="member-preview"
        >
          <div className={styles.head}>
            <MemberAvatar
              src={photo_url}
              user_id={user_id}
              initials={initials}
              avatar_mix={avatar_mix}
              className={styles.avatar}
            />
            <div className={styles.text}>
              <p className={styles.name}>{name}</p>
              {headline ? <p className={styles.headline}>{headline}</p> : null}
            </div>
          </div>
          <div>
            <Link href={href} className={buttonClass({ variant: "text" })}>
              {PROFILE_LINK_TEXT}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
