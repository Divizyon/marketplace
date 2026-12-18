/**
 * T-135: 52 geçmiş dönem taslağına görsel ekler. divizyon-veri'deki
 * 20261217203000_marketplace_past_period_images.sql dev'e uygulanmadan --yaz çalışmaz.
 *
 *   node scripts/t135/gorsel-yukle.mjs --drive <indirilen klasör>        # yalnız eşleştirme, yazmaz
 *   node --env-file=.env.local scripts/t135/gorsel-yukle.mjs --drive <klasör> --yaz
 *   node --env-file=.env.local scripts/t135/gorsel-yukle.mjs --geri-al   # bu betiğin eklediklerini siler
 *
 * Drive'da eşleşmeyen üründe veri/gorsel/<slug>/ (yukle.mjs --gorsel) kullanılır.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "veri");
const BUCKET = "marketplace-product-images";
const LEDGER = path.join(OUT, "gorsel-kayit.json");
const IMAGE = /\.(jpe?g|png|webp)$/i;
const argv = process.argv.slice(2);
const write = argv.includes("--yaz");
const undo = argv.includes("--geri-al");
const preview = argv.includes("--onizleme");
const driveDir = argv.includes("--drive") ? argv[argv.indexOf("--drive") + 1] : null;

/** Drive klasör numarası → etkinlik durağı. */
const EVENTS = {
  "02": "jam-2548-2",
  "04": "jam-2551-1",
  "05": "jam-2551-2",
  "07": "ggj-2026",
  18: "case-cargo-pilot",
  19: "case-web-sube",
};

const key = (value) =>
  value
    .trim()
    .toLocaleLowerCase("tr")
    .replace(/[şğüöçı]/g, (c) => ({ ş: "s", ğ: "g", ü: "u", ö: "o", ç: "c", ı: "i" })[c])
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "");

const slugify = (value) =>
  value
    .trim()
    .toLocaleLowerCase("tr")
    .replace(/[şğüöçı]/g, (c) => ({ ş: "s", ğ: "g", ü: "u", ö: "o", ç: "c", ı: "i" })[c])
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT" && fallback !== undefined) return fallback;
    throw error;
  }
}

/** kayit.json'daki her kaynak: "2526:<durak>:<sitedeki takım kaydı>" → ürün kimliği. */
async function readProducts() {
  const ledger = await readJson(path.join(OUT, "kayit.json"));
  // Silinmiş deneme kayıtları defterde durur; atlanır.
  const real = Object.entries(ledger.products).filter(
    ([source]) => !source.includes(":Örnek Takım "),
  );
  return real.map(([source, id]) => {
    const [, stop, ...rest] = source.split(":");
    const entry = rest.join(":");
    const names = new Set([entry, ...entry.split(" — ")].map(key).filter(Boolean));
    if (stop.startsWith("case-")) names.add(key(entry.replace(/ Squad$/, "")));
    const slug = slugify(`t135-${stop} ${entry}`).slice(0, 57).replace(/-+$/, "");
    return { id, stop, entry, slug, names, files: [], from: null };
  });
}

async function walk(dir, parts = []) {
  const found = [];
  for (const d of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) found.push(...(await walk(full, [...parts, d.name])));
    else if (!d.name.startsWith(".")) found.push({ full, parts });
  }
  return found;
}

/** Dosyanın klasör yolunda en içteki adı eşleşen ürün; etkinlik klasörü biliniyorsa yalnız o durak. */
function matchFile(products, parts) {
  const numbered = parts.map((p) => /^(\d{2})\D/.exec(p)?.[1]).find(Boolean);
  const stop = numbered ? (EVENTS[numbered] ?? "yok") : null;
  const pool = stop ? products.filter((p) => p.stop === stop) : products;
  if (stop?.startsWith("case-") && pool.length === 1) return pool[0];
  for (const part of [...parts].reverse()) {
    const names = new Set([part, ...part.split(/ - | — /)].map(key).filter(Boolean));
    const hits = pool.filter((p) => [...names].some((n) => p.names.has(n)));
    if (hits.length === 1) return hits[0];
  }
  return null;
}

async function collect(products) {
  const unmatched = new Map();
  if (driveDir) {
    for (const { full, parts } of await walk(path.resolve(driveDir))) {
      const product = matchFile(products, parts);
      if (product && IMAGE.test(full)) {
        product.files.push(full);
        product.from = "drive";
      } else {
        const where = parts.join("/") || ".";
        unmatched.set(where, (unmatched.get(where) ?? 0) + 1);
      }
    }
  }
  for (const product of products.filter((p) => !p.files.length)) {
    const dir = path.join(OUT, "gorsel", product.slug);
    const names = await readdir(dir).catch(() => []);
    product.files = names.filter((n) => IMAGE.test(n)).map((n) => path.join(dir, n));
    if (product.files.length) product.from = "site";
  }
  return unmatched;
}

/** Kapak: 16:9'a en yakın büyük görsel (kapak.jpg varsa o). Galeri en çok 8. */
async function choose(files) {
  const all = [];
  const bad = [];
  for (const file of [...files].sort()) {
    try {
      const buffer = await readFile(file);
      const meta = await sharp(buffer).metadata();
      const turned = (meta.orientation ?? 1) >= 5;
      const width = turned ? meta.height : meta.width;
      const height = turned ? meta.width : meta.height;
      const hash = createHash("sha256").update(buffer).digest("hex");
      if (!all.some((f) => f.hash === hash)) all.push({ file, buffer, width, height, hash });
    } catch {
      bad.push(path.basename(file));
    }
  }
  if (!all.length) return { cover: null, gallery: [], bad, extra: 0 };
  const big = all.filter((f) => f.width >= 1280 && f.height >= 720);
  const ratio = (f) => Math.abs(f.width / f.height - 16 / 9);
  const cover =
    all.find((f) => path.basename(f.file) === "kapak.jpg") ??
    [...(big.length ? big : all)].sort((a, b) => ratio(a) - ratio(b))[0];
  const rest = all.filter((f) => f !== cover);
  return { cover, gallery: rest.slice(0, 8), bad, extra: Math.max(0, rest.length - 8) };
}

async function render(file, kind) {
  const base = sharp(file.buffer).rotate().flatten({ background: "#ffffff" });
  const big = file.width >= 1280 && file.height >= 720;
  const resized =
    kind === "cover"
      ? base.resize(1280, 720, {
          fit: big ? "cover" : "contain",
          background: "#ffffff",
          position: "attention",
        })
      : base.resize(1920, 1920, { fit: "inside", withoutEnlargement: true });
  return resized.jpeg({ quality: 85 }).toBuffer();
}

/** Aynı kaynak dosya aynı yolu alır: tekrar çalıştırma mükerrer üretmez. */
const storageKey = (productId, file, kind) => {
  const h = createHash("sha256").update(`${kind}:${file.hash}`).digest("hex");
  return `${productId}/${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}.jpg`;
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
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`giriş: ${error.message}`);
  return { db: client.schema("marketplace"), bucket: client.storage.from(BUCKET) };
}

async function rowsOf(db, id) {
  const { data, error } = await db
    .from("product_images")
    .select("storage_key, kind")
    .eq("product_id", id);
  if (error) throw new Error(`görsel listesi: ${error.message}`);
  return data;
}

async function upload({ db, bucket }, product, ledger) {
  const { cover, gallery } = product.chosen;
  const wanted = [
    { file: cover, kind: "cover", position: 0 },
    ...gallery.map((file, i) => ({ file, kind: "gallery", position: i + 1 })),
  ].map((w) => ({ ...w, storageKey: storageKey(product.id, w.file, w.kind) }));
  const rows = await rowsOf(db, product.id);
  const have = new Set(rows.map((r) => r.storage_key));
  const mine = new Set(Object.keys(ledger));
  if (
    rows.some(
      (r) => !mine.has(r.storage_key) && !wanted.some((w) => w.storageKey === r.storage_key),
    )
  ) {
    return "atlandı: üründe başka görsel var, dokunulmadı";
  }
  let added = 0;
  let total = rows.length;
  for (const item of wanted) {
    if (have.has(item.storageKey) || total >= 9) continue;
    if (item.kind === "cover" && rows.some((r) => r.kind === "cover")) continue;
    const body = await render(item.file, item.kind);
    const sent = await bucket.upload(item.storageKey, body, {
      contentType: "image/jpeg",
      upsert: false,
    });
    if (sent.error && !/exist|duplicate/i.test(sent.error.message)) {
      throw new Error(`yükleme: ${sent.error.message}`);
    }
    ledger[item.storageKey] = product.id;
    await writeFile(LEDGER, JSON.stringify(ledger, null, 2));
    const { error } = await db.from("product_images").insert({
      product_id: product.id,
      storage_key: item.storageKey,
      kind: item.kind,
      position: item.position,
    });
    if (error) {
      await bucket.remove([item.storageKey]);
      throw new Error(`kayıt: ${error.code ?? ""} ${error.message}`);
    }
    added += 1;
    total += 1;
  }
  return added ? `${added} görsel eklendi` : "zaten vardı";
}

/** Yalnız gorsel-kayit.json'daki dosyalar: önce kayıt, sonra dosya. */
async function removeAll() {
  const ledger = await readJson(LEDGER, {});
  const { db, bucket } = await connect();
  let count = 0;
  for (const [storage, productId] of Object.entries(ledger)) {
    const removed = await db
      .from("product_images")
      .delete()
      .eq("product_id", productId)
      .eq("storage_key", storage);
    if (removed.error) throw new Error(`silme: ${removed.error.message}`);
    if ((await rowsOf(db, productId)).some((r) => r.storage_key === storage)) {
      console.log(`silinemedi (ürün taslak değil olabilir): ${storage}`);
      continue;
    }
    const file = await bucket.remove([storage]);
    if (file.error) throw new Error(`dosya silme: ${file.error.message}`);
    delete ledger[storage];
    await writeFile(LEDGER, JSON.stringify(ledger, null, 2));
    count += 1;
  }
  console.log(`Silinen görsel: ${count}`);
}

/** veri/onizleme/index.html: yüklenecek kapak ve galeri, yüklemeden önce gözle kontrol için. */
async function writePreview(ready, products) {
  const dir = path.join(OUT, "onizleme");
  await mkdir(dir, { recursive: true });
  const esc = (t) =>
    t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const cards = [];
  for (const product of products) {
    const { cover, gallery } = product.chosen;
    const shots = [];
    for (const [i, file] of [cover, ...gallery].filter(Boolean).entries()) {
      const name = `${product.slug}-${i === 0 ? "kapak" : `galeri-${i}`}.jpg`;
      await writeFile(path.join(dir, name), await render(file, i === 0 ? "cover" : "gallery"));
      shots.push(`<img src="${name}" loading="lazy" class="${i === 0 ? "cover" : ""}">`);
    }
    cards.push(
      `<section><h2>${esc(product.entry)} <small>${product.stop}</small></h2>${shots.join("") || "<p>görsel yok</p>"}</section>`,
    );
  }
  const html = `<!doctype html><meta charset="utf-8"><title>T-135 görsel önizleme</title>
<style>body{font:14px system-ui;margin:24px;background:#111;color:#eee}section{margin:0 0 28px}h2{font-size:16px}small{color:#999;font-weight:400}
img{height:120px;margin:0 6px 6px 0;border-radius:4px}img.cover{height:200px;outline:2px solid #4af}</style>
<h1>${ready.length}/${products.length} üründe görsel var (mavi çerçeve: kapak)</h1>${cards.join("")}`;
  await writeFile(path.join(dir, "index.html"), html);
  console.log(`Önizleme: ${path.join(dir, "index.html")}`);
}

async function main() {
  if (undo) return removeAll();
  const products = await readProducts();
  const unmatched = await collect(products);
  for (const product of products) product.chosen = await choose(product.files);
  const ready = products.filter((p) => p.chosen.cover);
  if (preview) return writePreview(ready, products);
  if (write) {
    const session = await connect();
    const ledger = await readJson(LEDGER, {});
    for (const product of ready) {
      try {
        product.result = await upload(session, product, ledger);
      } catch (error) {
        product.result = `HATA: ${error.message}`;
      }
      console.log(`${product.entry}: ${product.result}`);
    }
  }
  const failed = products.filter((p) => p.result?.startsWith("HATA")).length;
  const report = [
    "# T-135 görsel raporu",
    "",
    write ? `Hata: ${failed}` : "Yalnız eşleştirme: veritabanına hiçbir şey yazılmadı.",
    `Görseli olan ürün: ${ready.length}/${products.length} (drive: ${ready.filter((p) => p.from === "drive").length}, site: ${ready.filter((p) => p.from === "site").length})`,
    "",
    "| Ürün | Etkinlik | Kaynak | Kapak | Galeri | Sonuç | Not |",
    "|---|---|---|---|---|---|---|",
    ...products.map((p) => {
      const c = p.chosen;
      const notes = [];
      if (c.gallery.length < 2) notes.push("galeri 2'den az (yayın için gözden geçirin)");
      if (c.extra) notes.push(`${c.extra} görsel sınır dışı`);
      if (c.bad.length) notes.push(`okunamadı: ${c.bad.join(", ")}`);
      return `| ${p.entry} | ${p.stop} | ${p.from ?? "-"} | ${c.cover ? path.basename(c.cover.file) : "-"} | ${c.gallery.length} | ${p.result ?? "-"} | ${notes.join("; ")} |`;
    }),
    "",
    "## Ürünle eşleşmeyen ya da görsel olmayan dosyalar",
    "",
    ...[...unmatched].sort().map(([where, n]) => `- ${where}: ${n} dosya`),
  ].join("\n");
  await writeFile(path.join(OUT, "gorsel-rapor.md"), `${report}\n`);
  console.log(write ? `Rapor: veri/gorsel-rapor.md (hata: ${failed})` : report);
  if (failed) process.exitCode = 1;
}

await main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
