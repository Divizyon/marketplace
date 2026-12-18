/**
 * T-135: 2526.divizyon.org'daki takım ürünlerini geçmiş dönem ürünü TASLAĞI olarak yükler.
 * Kişi adları repoda tutulmaz; her çalıştırmada siteden okunur. Çalıştırma: README.md
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = process.env.T135_SITE ?? "https://2526.divizyon.org";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "veri");
const args = new Set(process.argv.slice(2));
const write = args.has("--yaz");
const images = args.has("--gorsel");
const sample = args.has("--ornek");
const dryRun = args.has("--dry-run");
const remove = args.has("--sil");
/** Betiğin eklediği ürünlerin işareti; toplu silme bu ön eke göre seçer. */
const MARK = "t135-";
const LEDGER = path.join(OUT, "kayit.json");

const STOPS = {
  "jam-2548-2": { label: "Açık Bilgi Platformu", date: "2025-11-26" },
  "jam-2551-1": { label: "Afet ve İklim Oyun Jam", date: "2025-12-19" },
  "jam-2551-2": { label: "FinTech Web Şube", date: "2025-12-19" },
  "ggj-2026": { label: "GGJ 2026", date: "2026-01-30" },
  "case-cargo-pilot": { label: "Case Sprint", date: "2026-05-19" },
  "case-web-sube": { label: "Case Sprint", date: "2026-05-19" },
};
const SKIP_TEAMS = new Set(["Lorem ipsum"]);
// Sitede takım adı altında duran ürünlerin adları. Listede olmayanda ürün adı = takım adı.
const PRODUCTS = {
  "Maskesizler — Masks of Jungle": ["Masks of Jungle", "Maskesizler"],
  "Hallederiz — Mask Collector": ["Mask Collector", "Hallederiz"],
  "Two Face — Project: Sümük": ["Project: Sümük", "Two Face"],
  "Jam of Kangal's — Echoes Of My Past": ["Echoes Of My Past", "Jam of Kangal's"],
  "PROTOCOL: QUARANTINE — harakiri": ["PROTOCOL: QUARANTINE", "harakiri"],
  "Others — Harmony of Masks": ["Harmony of Masks", "Others"],
  "hallederiz v2 — Mask Survivor": ["Mask Survivor", "hallederiz v2"],
  "ShortWay — Status: Filtered": ["Status: Filtered", "ShortWay"],
  "Avcı Palyaço — DuoMask": ["DuoMask", "Avcı Palyaço"],
  "Cargo Pilot Squad": ["Cargo Pilot", "Cargo Pilot Squad"],
  "Web Şube 2.0 Squad": ["Web Şube 2.0", "Web Şube 2.0 Squad"],
};
const IMAGE_KEY = { "hallederiz v2 — Mask Survivor": "Mask Survivor" };

/** Aynı ad kuralı (Emine, 14 Ara): Türkçe küçük harf, ş→s ğ→g ü→u ö→o ç→c ı→i, kırp. */
const nameKey = (value) =>
  value
    .trim()
    .toLocaleLowerCase("tr")
    .replace(/[şğüöçı]/g, (c) => ({ ş: "s", ğ: "g", ü: "u", ö: "o", ç: "c", ı: "i" })[c]);

const slugify = (value) =>
  nameKey(value)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

async function getText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} → ${response.status}`);
  return response.text();
}

async function readSite() {
  const [details, outputs] = await Promise.all(
    ["details", "outputs"].map((file) => getText(`${SITE}/js/${file}.js`)),
  );
  const start = outputs.indexOf("{", outputs.indexOf("OUTPUTS"));
  const byStop = JSON.parse(outputs.slice(start, outputs.lastIndexOf("}") + 1));
  const items = [];
  for (const stop of Object.keys(STOPS)) {
    const from = details.indexOf(`"${stop}": {`);
    if (from < 0) throw new Error(`Sitede durak bulunamadı: ${stop}`);
    const rest = details.slice(from + 5);
    const next = rest.search(/\n {2}"[a-z0-9-]+": \{/);
    const block = next < 0 ? rest : rest.slice(0, next);
    const teams = block.matchAll(/name:\s*("(?:[^"\\]|\\.)*"),\s*members:\s*(\[[^\]]*\])/g);
    for (const [, rawName, rawMembers] of teams) {
      const entry = JSON.parse(rawName);
      if (SKIP_TEAMS.has(entry)) continue;
      items.push({
        stop,
        entry,
        members: JSON.parse(rawMembers),
        images: byStop[stop]?.[IMAGE_KEY[entry] ?? entry] ?? [],
      });
    }
  }
  return items;
}

const SAMPLE = [
  { stop: "jam-2548-2", entry: "Örnek Takım A", members: ["Test Kişi Bir"], images: [] },
  { stop: "jam-2551-1", entry: "Örnek Takım B", members: ["Test Kişi İki"], images: [] },
];

/** Kaynak kimliği (durak + sitedeki takım kaydı) → sayfa adresi. Sonda "-2" eki için yer bırakır. */
function sourceSlug({ stop, entry }) {
  return slugify(`${MARK}${stop} ${entry}`).slice(0, 57).replace(/-+$/, "");
}

const sameSource = (slug, base) =>
  slug === base || (slug?.startsWith(`${base}-`) && /^\d+$/.test(slug.slice(base.length + 1)));

function plan(items) {
  const used = new Set();
  const planned = items.map((item) => {
    const [product, team] = PRODUCTS[item.entry] ?? [item.entry, item.entry];
    let name = product;
    if (used.has(nameKey(name))) name = `${product} (${STOPS[item.stop].label})`;
    used.add(nameKey(name));
    const members = item.members.filter((m) => !/^ve (diğer )?takım/i.test(m.trim()));
    const notes = [];
    if (!PRODUCTS[item.entry]) notes.push("ürün adı yerine takım adı kullanıldı");
    if (name !== product) notes.push("aynı ad iki kez geçtiği için etkinlik adı eklendi");
    if (members.length < item.members.length) notes.push("üye listesi sitede eksik");
    if (!members.length) notes.push("üye yok");
    if (!item.images.length) notes.push("görsel yok");
    const source = `2526:${item.stop}:${item.entry}`;
    return { ...item, source, name, team, members, slug: sourceSlug(item), notes };
  });
  for (const a of planned) {
    if (planned.some((b) => b !== a && sameSource(b.slug, a.slug))) {
      throw new Error(`Kaynak kimliği çakışıyor: ${a.slug}`);
    }
  }
  return planned;
}

/** Kapak 16:9 en az 1280×720; küçük görsel kesilmez, boşlukla tamamlanır. Galeri en çok 8. */
async function prepareImages(item) {
  if (!item.images.length) return;
  const { default: sharp } = await import("sharp");
  const files = [];
  for (const source of item.images) {
    const response = await fetch(new URL(source, `${SITE}/`), {
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`${source} → ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const { width, height } = await sharp(buffer).metadata();
    files.push({ buffer, width, height });
  }
  const big = files.filter((f) => f.width >= 1280 && f.height >= 720);
  const ratio = (f) => Math.abs(f.width / f.height - 16 / 9);
  const cover = [...(big.length ? big : files)].sort((a, b) => ratio(a) - ratio(b))[0];
  const dir = path.join(OUT, "gorsel", item.slug);
  await mkdir(dir, { recursive: true });
  await sharp(cover.buffer)
    .resize(1280, 720, {
      fit: big.length ? "cover" : "contain",
      background: "#ffffff",
      position: "attention",
    })
    .jpeg({ quality: 88 })
    .toFile(path.join(dir, "kapak.jpg"));
  const gallery = files.filter((f) => f !== cover).slice(0, 8);
  await Promise.all(
    gallery.map((f, i) => writeFile(path.join(dir, `galeri-${i + 1}.jpg`), f.buffer)),
  );
  if (!big.length) item.notes.push("kapak boşlukla tamamlandı, gözle kontrol et");
  if (gallery.length < 2) item.notes.push("galeri için en az 2 görsel gerekli");
}

function check({ data, error }, what) {
  if (error) throw new Error(`${what}: ${error.code ?? ""} ${error.message}`);
  return data;
}

async function connect() {
  const { createClient } = await import("@supabase/supabase-js");
  const {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    T135_EMAIL: email,
    T135_PASSWORD: password,
  } = process.env;
  if (!url || !key || !email || !password) {
    throw new Error("Supabase adresi, anahtarı, T135_EMAIL ve T135_PASSWORD gerekli (README).");
  }
  const client = createClient(url, key, { auth: { persistSession: false } });
  check(await client.auth.signInWithPassword({ email, password }), "giriş");
  return client.schema("marketplace");
}

async function readProducts(db) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const page = check(
      await db
        .from("products")
        .select("id, name, slug, status, updated_at")
        .eq("is_deleted", false)
        .order("id")
        .range(from, from + 999),
      "ürün listesi",
    );
    all.push(...page);
    if (page.length < 1000) return all;
  }
}

async function readLedger() {
  try {
    return JSON.parse(await readFile(LEDGER, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { products: {}, teams: [] };
    throw error;
  }
}

/** Sayfa adresi silinmiş bir kayıtta kaldıysa (toplu silme sonrası) sonuna sayı ekler. */
async function createProduct(db, item, fields) {
  for (let n = 1; n <= 9; n += 1) {
    const response = await db.rpc("create_past_period_product", {
      ...fields,
      p_slug: n === 1 ? item.slug : `${item.slug}-${n}`,
    });
    if (response.error?.code !== "23505") return check(response, "ürün")[0];
  }
  throw new Error("ürün: sayfa adresi için boş ek bulunamadı");
}

async function load(items) {
  const db = await connect();
  const past = new Set(check(await db.rpc("list_past_period_product_ids"), "geçmiş ürün listesi"));
  const periods = check(await db.rpc("list_periods"), "dönem listesi");
  const products = await readProducts(db);
  const ledger = await readLedger();
  const teams = new Map();
  for (const item of items) {
    try {
      const { date } = STOPS[item.stop];
      const period = periods.find((p) => p.starts_on <= date && date <= p.ends_on);
      if (!period) item.notes.push(`${date} için dönem tanımlı değil`);
      // Sıra: yerel kayıt defteri, kaynak kimliği (sayfa adresi), sonra aynı ad.
      const mine =
        products.find((p) => p.id === ledger.products[item.source]) ??
        products.find((p) => past.has(p.id) && sameSource(p.slug, item.slug));
      let id = mine?.id;
      if (id) {
        item.result = "zaten vardı";
      } else if (products.some((p) => p.name && nameKey(p.name) === nameKey(item.name))) {
        item.result = "atlandı: aynı adlı kayıt var, dokunulmadı";
        continue;
      } else {
        if (!teams.has(nameKey(item.team))) {
          const [team] = check(
            await db.rpc("create_team", {
              p_name: item.team,
              p_is_active: false,
              p_period_ids: period ? [period.id] : [],
            }),
            "ekip",
          );
          teams.set(nameKey(item.team), team.id);
          if (!team.already_exists) ledger.teams.push(team.id);
        }
        const created = await createProduct(db, item, {
          p_name: item.name,
          p_period_id: period?.id ?? null,
          p_team_id: teams.get(nameKey(item.team)),
        });
        id = created.id;
        item.result = "taslak oluşturuldu";
      }
      ledger.products[item.source] = id;
      await writeFile(LEDGER, JSON.stringify(ledger, null, 2));
      const guests = check(
        await db.from("product_guest_members").select("full_name").eq("product_id", id),
        "üye listesi",
      );
      const known = new Set(guests.map((g) => nameKey(g.full_name)));
      for (const member of item.members) {
        if (known.has(nameKey(member))) continue;
        check(
          await db.rpc("upsert_guest_member", { p_product_id: id, p_full_name: member }),
          "hesapsız üye",
        );
      }
    } catch (error) {
      item.result = `HATA: ${error.message}`;
    }
  }
}

/** İşaretli taslakları listeler; --onayla ile siler (yumuşak silme). Yayımlanmış ürün silinmez. */
async function removeMarked() {
  const db = await connect();
  const past = new Set(check(await db.rpc("list_past_period_product_ids"), "geçmiş ürün listesi"));
  const marked = (await readProducts(db)).filter((p) => past.has(p.id) && p.slug?.startsWith(MARK));
  for (const product of marked) {
    let result = product.status === "draft" ? "silinecek" : `${product.status}: silinmez`;
    if (product.status === "draft" && args.has("--onayla")) {
      const deleted = check(
        await db.rpc("delete_past_period_draft", {
          p_product_id: product.id,
          p_expected_updated_at: product.updated_at,
        }),
        product.name,
      );
      result = deleted ? "silindi" : "silinemedi (kayıt değişmiş), tekrar çalıştırın";
    }
    console.log(`${product.slug} | ${product.name} | ${result}`);
  }
  console.log(`İşaretli kayıt: ${marked.length}`);
}

/** Yazmadan önce onaya sunulan döküm: kayıt sayıları ve alanlar. Kişi adı içermez. */
function dryRunReport(items) {
  const n = items.length;
  const teamCount = new Set(items.map((i) => nameKey(i.team))).size;
  const memberCount = items.reduce((sum, i) => sum + i.members.length, 0);
  return [
    "# T-135 dry-run",
    "",
    "Veritabanına bağlanılmadı; var olan kayıtlarla çakışma bu çıktıda görünmez.",
    "",
    `- Ürün taslağı: ${n}`,
    `- Ekip: en çok ${teamCount} (aynı adlı varsa o kullanılır; yeniler pasif)`,
    `- Hesapsız üye: ${memberCount} (vitrinde adı kapalı)`,
    "",
    "| Alan | Yazılan |",
    "|---|---|",
    `| name | ${n}/${n} |`,
    `| slug | ${n}/${n} (\`${MARK}<durak>-<takım kaydı>\`: kaynak kimliği ve silme işareti) |`,
    `| period_id | ${n} ürün, etkinlik tarihini kapsayan dönem varsa |`,
    `| team_id | ${n}/${n} |`,
    `| status | ${n}/${n} draft |`,
    "| is_past_period | evet |",
    "| summary, description, category, platform, source, maturity | boş (sitede yok) |",
    "| görseller, bağlantılar | yazılmaz |",
    "",
    "| Ürün | Ekip | Etkinlik tarihi | Üye | Not | slug |",
    "|---|---|---|---|---|---|",
    ...items.map(
      (i) =>
        `| ${i.name} | ${i.team} | ${STOPS[i.stop].date} | ${i.members.length} | ${i.notes.join("; ")} | ${i.slug} |`,
    ),
  ].join("\n");
}

async function main() {
  if (dryRun && (write || args.has("--onayla"))) {
    throw new Error("--dry-run, --yaz ve --onayla ile birlikte kullanılamaz.");
  }
  if (remove) return removeMarked();
  if (write && !sample && !args.has("--gercek")) {
    throw new Error("Gerçek veriyi yazmak için Yankı onayından sonra --yaz --gercek kullanın.");
  }
  const items = plan(sample ? SAMPLE : await readSite());
  await mkdir(OUT, { recursive: true });
  if (dryRun) {
    const text = dryRunReport(items);
    await writeFile(path.join(OUT, "dry-run.md"), `${text}\n`);
    console.log(text);
    return;
  }
  if (images) {
    for (const item of items) {
      try {
        await prepareImages(item);
      } catch (error) {
        item.notes.push(`görsel hazırlanamadı: ${error.message}`);
      }
    }
  }
  if (write) await load(items);
  const count = (start) => items.filter((i) => i.result?.startsWith(start)).length;
  const report = [
    "# T-135 raporu",
    "",
    write
      ? `Oluşturulan: ${count("taslak")}, zaten vardı: ${count("zaten")}, atlanan: ${count("atlandı")}, hata: ${count("HATA")}`
      : `Önizleme: ${items.length} ürün. Veritabanına hiçbir şey yazılmadı.`,
    "Hepsi taslak: özet, açıklama, kategori, platform ve kaynak sitede yok. Görseller yüklenmedi.",
    "",
    "| Ürün | Ekip | Üye | Görsel | Sonuç | Not |",
    "|---|---|---|---|---|---|",
    ...items.map(
      (i) =>
        `| ${i.name} | ${i.team} | ${i.members.length} | ${i.images.length} | ${i.result ?? "-"} | ${i.notes.join("; ")} |`,
    ),
  ].join("\n");
  await writeFile(path.join(OUT, "rapor.md"), `${report}\n`);
  console.log(report);
  if (count("HATA")) process.exitCode = 1;
}

await main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
