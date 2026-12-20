/**
 * T-135: geçmiş dönem taslaklarının dönemini etkinlik tarihine göre atar ve eksiksiz olanları yayımlar.
 *   node --env-file=.env.local scripts/t135/donem-yayin.mjs                 # yalnız rapor, hiçbir şey yazmaz
 *   node --env-file=.env.local scripts/t135/donem-yayin.mjs --donem-yaz     # boş dönemi, tarihi kapsayan döneme atar
 *   node --env-file=.env.local scripts/t135/donem-yayin.mjs --yayinla       # zorunlu alanları tam taslakları yayımlar
 *   node --env-file=.env.local scripts/t135/donem-yayin.mjs --donem-olustur "Ad,2025-09-01,2025-12-31"
 *     # yeni dönem açar (adı ve tarihleri Program Ekibi belirler; çakışan dönem açılamaz)
 * Dolu dönemi değiştirmez. Yayımlama yalnız geçmiş dönem taslağında, zorunlu alanlar tam ve tam 1 kapak varsa yapılır.
 * Yayında olup kapağı olmayan ürünler raporda ayrıca listelenir (çıkış kodu 1).
 * Sayfa adresine (t135-…) dokunulmaz.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const value = (f) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};
const setPeriods = has("--donem-yaz");
const publish = has("--yayinla");
const newPeriod = value("--donem-olustur");

// yukle.mjs'deki STOPS ile aynı tarihler.
const DATES = {
  "jam-2548-2": "2025-11-26",
  "jam-2551-1": "2025-12-19",
  "jam-2551-2": "2025-12-19",
  "ggj-2026": "2026-01-30",
  "case-cargo-pilot": "2026-05-19",
  "case-web-sube": "2026-05-19",
};

const check = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.code ?? ""} ${error.message}`);
  return data;
};

async function connect() {
  const { createClient } = await import("@supabase/supabase-js");
  const {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: apiKey,
    T135_EMAIL: email,
    T135_PASSWORD: password,
  } = process.env;
  if (!url || !apiKey || !email || !password) {
    throw new Error("Supabase adresi, anahtarı, T135_EMAIL ve T135_PASSWORD gerekli (README).");
  }
  const client = createClient(url, apiKey, { auth: { persistSession: false } });
  check(await client.auth.signInWithPassword({ email, password }), "giriş");
  return client.schema("marketplace");
}

const ledger = JSON.parse(await readFile(path.join(DIR, "veri", "kayit.json"), "utf8"));
const db = await connect();
const lines = [];

if (newPeriod) {
  const [name, starts, ends] = newPeriod.split(",").map((s) => s.trim());
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(starts ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(ends ?? "")) {
    throw new Error('--donem-olustur "Ad,YYYY-AA-GG,YYYY-AA-GG" biçiminde olmalı');
  }
  const id = check(
    await db.rpc("create_period", { p_name: name, p_starts_on: starts, p_ends_on: ends }),
    "dönem oluşturma",
  );
  console.log(`Dönem oluşturuldu: ${name} (${starts} – ${ends}) ${id}`);
}

const periods = check(await db.rpc("list_periods"), "dönem listesi");
const periodFor = (date) => periods.find((p) => p.starts_on <= date && date <= p.ends_on);

const REQUIRED = ["name", "summary", "description", "category", "platform", "source", "slug", "period_id", "team_id"];
const missing = (p) => REQUIRED.filter((k) => !String(p[k] ?? "").trim());

// QA (T-135, 20 Ara): normal gönderim akışı tam 1 kapak ister; geçmiş ürün yayın fonksiyonu
// kapağa bakmadığı için kapak denetimi burada yapılır. Kapaksız ürün yayımlanmaz.
const hasCover = async (productId) => {
  const rows = check(
    await db.from("product_images").select("kind").eq("product_id", productId).eq("kind", "cover"),
    "kapak listesi",
  );
  return rows.length === 1;
};

let periodSet = 0;
let published = 0;
const coverless = [];
const noPeriod = new Set();

for (const [key, id] of Object.entries(ledger.products)) {
  const [, stop] = key.split(":");
  const date = DATES[stop];
  if (!date) continue; // örnek takım kayıtları vb.
  try {
    let [p] = check(
      await db
        .from("products")
        .select("id, name, slug, status, summary, description, category, platform, source, period_id, team_id, updated_at")
        .eq("id", id)
        .eq("is_deleted", false),
      "ürün",
    );
    if (!p) throw new Error("ürün bulunamadı");
    const note = [];
    const target = periodFor(date);

    if (!p.period_id) {
      if (!target) {
        noPeriod.add(date);
        note.push(`${date} için dönem yok`);
      } else if (setPeriods) {
        const at = check(
          await db.rpc("set_product_period", {
            p_product_id: p.id,
            p_period_id: target.id,
            p_expected_updated_at: p.updated_at,
          }),
          "dönem atama",
        );
        if (!at) throw new Error("kayıt arada değişmiş, tekrar çalıştırın");
        p = { ...p, period_id: target.id, updated_at: at };
        periodSet += 1;
        note.push(`dönem atandı: ${target.name}`);
      } else {
        note.push(`dönem atanacak: ${target.name}`);
      }
    } else {
      note.push("dönemi dolu");
    }

    const eksik = missing(p);
    const covered = await hasCover(p.id);
    if (!covered) eksik.push("kapak");
    if (p.status === "published") {
      note.push("zaten yayında");
      if (!covered) {
        coverless.push(p.name);
        note.push("UYARI: yayında ama kapaksız; kapak eklenmeli (gorsel-yukle.mjs) ya da Program Ekibi yayından kaldırmalı");
      }
    } else if (p.status !== "draft" && p.status !== "unpublished") {
      note.push(`durum ${p.status}, dokunulmadı`);
    } else if (eksik.length > 0) {
      note.push(`yayımlanamaz, eksik: ${eksik.join(", ")}`);
    } else if (publish) {
      const at = check(
        await db.rpc("publish_past_period_product", {
          p_product_id: p.id,
          p_expected_updated_at: p.updated_at,
        }),
        "yayımlama",
      );
      if (!at) throw new Error("kayıt arada değişmiş, tekrar çalıştırın");
      published += 1;
      note.push("yayımlandı");
    } else {
      note.push("yayımlanabilir");
    }
    lines.push(`${p.name} (${stop}): ${note.join("; ")}`);
  } catch (error) {
    lines.push(`${key}: HATA ${error.message}`);
  }
}

const report = [
  "# T-135 dönem ve yayın raporu",
  "",
  !setPeriods && !publish ? "Önizleme: hiçbir şey yazılmadı." : `Dönem atanan: ${periodSet} · Yayımlanan: ${published}`,
  "",
  "## Mevcut dönemler",
  ...periods.map((p) => `- ${p.name}: ${p.starts_on} – ${p.ends_on} (${p.product_count} ürün)`),
  noPeriod.size ? `\nDönemi olmayan etkinlik tarihleri: ${[...noPeriod].join(", ")}` : "",
  coverless.length
    ? `\n## Yayında ama kapaksız (${coverless.length})\n${coverless.map((n) => `- ${n}`).join("\n")}\nKapak eklenmeli (gorsel-yukle.mjs) ya da Program Ekibi yayından kaldırmalı (T-135 QA).`
    : "",
  "",
  "## Ürünler",
  ...lines.map((l) => `- ${l}`),
].join("\n");
await writeFile(path.join(DIR, "veri", "donem-rapor.md"), `${report}\n`);
console.log(report);
if (lines.some((l) => l.includes("HATA")) || coverless.length) process.exitCode = 1;
