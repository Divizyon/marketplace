import type { CSSProperties, ReactNode } from "react";
import { robot_variant } from "./robot-avatar";
import styles from "./RobotAvatar.module.css";

type Head = {
  shape: ReactNode;
  screen: { x: number; y: number; width: number; height: number; rx: number };
  /** Kafanın üst kenarı ve sol kenarı: anten ve kulaklar buna göre durur. */
  top: number;
  left: number;
};

const HEADS: readonly Head[] = [
  {
    shape: <rect x="21" y="31" width="58" height="47" rx="17" />,
    screen: { x: 28, y: 39, width: 44, height: 31, rx: 12 },
    top: 31,
    left: 21,
  },
  {
    shape: <rect x="17" y="35" width="66" height="41" rx="19" />,
    screen: { x: 24, y: 42, width: 52, height: 27, rx: 13 },
    top: 35,
    left: 17,
  },
  {
    shape: <rect x="25" y="27" width="50" height="53" rx="20" />,
    screen: { x: 31, y: 36, width: 38, height: 32, rx: 13 },
    top: 27,
    left: 25,
  },
  {
    shape: <circle cx="50" cy="54" r="28" />,
    screen: { x: 29, y: 41, width: 42, height: 28, rx: 13 },
    top: 26,
    left: 22,
  },
];

const EYES: readonly ReactNode[] = [
  <g key="bars" className={styles.face}>
    <rect x="-13" y="-9" width="6.5" height="11" rx="3.2" />
    <rect x="6.5" y="-9" width="6.5" height="11" rx="3.2" />
  </g>,
  <g key="dots" className={styles.face}>
    <circle cx="-10" cy="-4" r="4.8" />
    <circle cx="10" cy="-4" r="4.8" />
  </g>,
  <path key="happy" className={styles.line} d="M-15-2q5-7 10 0M5-2q5-7 10 0" />,
  <g key="wink">
    <path className={styles.line} d="M-15-4h9" />
    <circle className={styles.face} cx="10" cy="-4" r="4.8" />
  </g>,
];

const MOUTHS = ["M-5 7q5 4.5 10 0", "M-4 8h8", "M-4 8.5q4 1 8-2.5"] as const;

function Top({ kind, top }: { kind: number; top: number }) {
  if (kind === 0) {
    return (
      <>
        <path className={styles.stem} d={`M50 ${top + 2}v-11`} />
        <circle className={styles.accent} cx="50" cy={top - 12} r="5" />
      </>
    );
  }
  if (kind === 1) {
    return <rect className={styles.accent} x="40" y={top - 5} width="20" height="10" rx="4" />;
  }
  return <path className={styles.stem} d={`M40 ${top + 3}v-9M60 ${top + 3}v-9`} />;
}

/**
 * Robot avatar (T-197). Kapsayıcısını doldurur; boyutu ve yuvarlaklığı kapsayıcı verir. Ad yanında
 * yazılı olduğu için süstür. Tema yalnız CSS'tedir; hook yoktur, sunucuda da çizilir.
 */
export function RobotAvatar({ user_id }: { user_id: string }) {
  const { color, form } = robot_variant(user_id);
  const head = HEADS[form % HEADS.length] ?? HEADS[0]!;
  const { screen } = head;
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      className={styles.robot}
      style={{ "--robot-color": color } as CSSProperties}
    >
      <rect className={styles.ground} width="100" height="100" />
      <path className={styles.detail} d="M24 100a26 15 0 0 1 52 0z" />
      <Top kind={form % 3} top={head.top} />
      <rect className={styles.detail} x={head.left - 5} y="47" width="10" height="17" rx="5" />
      <rect className={styles.detail} x={95 - head.left} y="47" width="10" height="17" rx="5" />
      <g className={styles.head}>{head.shape}</g>
      <rect className={styles.screen} {...screen} />
      <g transform={`translate(50 ${screen.y + screen.height / 2})`}>
        {EYES[(form + Math.floor(form / 4)) % EYES.length]}
        <path className={styles.line} d={MOUTHS[form % MOUTHS.length]} />
      </g>
    </svg>
  );
}
