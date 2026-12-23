"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

export type AfterAction = "kaydet" | "begen";

/**
 * Girişsiz basılan Kaydet/Beğen girişten dönünce `?sonra=` ile gelir (T-162). Girişliyse işlemi
 * bir kez çalıştırır, sonra parametreyi adresten siler; yenilemede tekrar etmez. Değeri
 * doğrulayan `safeRedirectPath`'tir; burada yalnız bu düğmenin kendi değeri işlenir.
 */
export function useAfterSignIn(kind: AfterAction, signedIn: boolean, run: () => void) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const wanted = params.get("sonra") === kind;
  const started = useRef(false);
  const latest = useRef(run);

  useEffect(() => {
    latest.current = run;
  });

  useEffect(() => {
    if (!signedIn || !wanted || started.current) return;
    started.current = true;
    latest.current();
    const rest = new URLSearchParams(params.toString());
    rest.delete("sonra");
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [signedIn, wanted, params, pathname, router]);
}
