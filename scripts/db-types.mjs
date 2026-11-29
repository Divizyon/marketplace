/**
 * Veritabanı tiplerini divizyon-veri pipeline çıktısından çeker → src/lib/database.types.ts
 * TODO(Tech Lead / ortak katman): Süreç ortak katman ekibiyle teyit edilecek (tech stack · Açık konular).
 * Kullanım:  DB_TYPES_URL=<divizyon-veri'deki tip dosyasının raw adresi> npm run db:types
 */
import { writeFile } from "node:fs/promises";

const url = process.env.DB_TYPES_URL;
if (!url) {
  console.error(
    "DB_TYPES_URL tanımlı değil. divizyon-veri'deki üretilmiş tip dosyasının adresini verin.\n" +
      "Örnek: DB_TYPES_URL=https://raw.githubusercontent.com/<org>/divizyon-veri/main/<yol>/database.types.ts npm run db:types",
  );
  process.exit(1);
}

const res = await fetch(url);
if (!res.ok) {
  console.error(`Tipler indirilemedi: HTTP ${res.status}`);
  process.exit(1);
}
await writeFile("src/lib/database.types.ts", await res.text());
console.log("src/lib/database.types.ts güncellendi. Değişikliği commit edin.");
