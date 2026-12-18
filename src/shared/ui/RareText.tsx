"use client";

import { useEffect, useState } from "react";
import { chance } from "./chance";

/** `text`; `p` ihtimalle `rare`. Seçim hidrasyondan sonra yapılır (sunucu çıktısıyla uyuşmazlık olmaz). */
export function RareText({ text, rare, p }: { text: string; rare: string; p: number }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (chance(p)) setShown(rare); // eslint-disable-line react-hooks/set-state-in-effect
  }, [p, rare]);
  return <>{shown}</>;
}
