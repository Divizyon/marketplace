"use client";

import { motion } from "motion/react";

/** Seçili sekmenin zemini sekmeden sekmeye kayar (tek ortak `layoutId`). */
export function ProfileTabIndicator({ className }: { className: string }) {
  return (
    <motion.span
      layoutId="profile-tab-current"
      className={className}
      transition={{ type: "spring", bounce: 0.15, duration: 0.38 }}
      aria-hidden
    />
  );
}
