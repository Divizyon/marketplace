import type { ApiRef } from "./types";

/**
 * Sözleşmedeki olgunluk ölçeği (sabit sözlük). Kimlikler Program İzleme ile birebir aynıdır.
 * DB kodu `discontinued`, sözleşmede `stopped`: eşleme yalnızca burada yapılır, DB'ye dokunulmaz.
 */
export const MATURITY_LEVELS = [
  {
    id: "demo",
    name: "Demo",
    description: "Temel fikir çalışır hâlde, gerçek kullanıma hazır değil",
  },
  {
    id: "beta",
    name: "Beta",
    description: "Ana özellikler çalışıyor, gerçek kullanıcılarla test ediliyor",
  },
  {
    id: "live",
    name: "Yayında",
    description: "Kararlı ve herkese açık, çalışan demo ya da mağaza bağlantısı var",
  },
  { id: "stopped", name: "Durduruldu", description: "Geliştirme ve destek sona erdi" },
] as const;

const DB_TO_API: Record<string, string> = {
  demo: "demo",
  beta: "beta",
  live: "live",
  discontinued: "stopped",
};

/** DB olgunluk kodunu sözleşme kimliğine çevirir; bilinmeyen ya da boş kod `null`. */
export function to_maturity_id(code: string | null): string | null {
  return code && Object.hasOwn(DB_TO_API, code) ? DB_TO_API[code] : null;
}

export function to_maturity(code: string | null): ApiRef | null {
  const id = to_maturity_id(code);
  const level = MATURITY_LEVELS.find((l) => l.id === id);
  return level ? { id: level.id, name: level.name } : null;
}
