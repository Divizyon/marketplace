"use client";

import Link from "next/link";
import { createContext, useContext, type ComponentProps } from "react";

type Navigate = (href: string, options: { scroll: boolean }) => Promise<void>;

export const ShowcaseNavigation = createContext<Navigate | null>(null);

export function useSafeNavigate() {
  return useContext(ShowcaseNavigation);
}

type LinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string };

/** Vitrin içi düz gezinmeyi devralır. Link yeni sekme ve betiksiz gezinmeyi korur. */
export function SafeLink({ href, scroll = true, ...props }: LinkProps) {
  const navigate = useSafeNavigate();
  return (
    <Link
      {...props}
      href={href}
      scroll={scroll}
      prefetch={false}
      onNavigate={(event) => {
        if (!navigate) return;
        event.preventDefault();
        void navigate(href, { scroll });
      }}
    />
  );
}
