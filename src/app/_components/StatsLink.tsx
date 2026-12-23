"use client";

import { ChartNoAxesColumn } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonClass } from "@/shared/ui/Button";

const STATS_PATH = "/stats";

/** Mobil üst çubuktaki İstatistikler düğmesi (T-209); ikon kenar çubuğundakiyle aynıdır. */
export function StatsLink() {
  return <StatsLinkView current={usePathname() === STATS_PATH} />;
}

/** Adres okunurken aynı düğme, seçili görünmeden. */
export function StatsLinkFallback() {
  return <StatsLinkView current={false} />;
}

function StatsLinkView({ current }: { current: boolean }) {
  return (
    <Link
      href={STATS_PATH}
      aria-label="İstatistikler"
      aria-current={current ? "page" : undefined}
      className={buttonClass({ variant: "icon" })}
    >
      <ChartNoAxesColumn size={20} aria-hidden />
    </Link>
  );
}
