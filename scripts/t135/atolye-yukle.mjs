/**
 * T-135: atölye ve bireysel çıktıları geçmiş dönem ürünü TASLAĞI olarak yükler. Yayımlamaz.
 * Girdi plan.json'dur: kişi adı içerir, repoya girmez (scripts/t135/veri/ altında tutulur).
 * Her öğe: { kind: "kişi"|"takım", atolye, etiket, stop, name, klasor, members[], category,
 *   platform, source, images, summary, description }. "klasor" ledger anahtarını ve sayfa
 * adresini belirler; "stop" etkinlik durağıdır. Değerler marketplace sözlüklerindendir.
 *
 *   node scripts/t135/atolye-yukle.mjs --plan <plan.json> --kayit scripts/t135/veri/kayit.json
 *   node --env-file=.env.local scripts/t135/atolye-yukle.mjs --plan <plan.json> --kayit <kayit.json> --yaz --gercek
 *
 * Varsayılan dry-run: veritabanına bağlanmaz. Yazma, Program Ekibi hesabıyla T135_EMAIL ve
 * T135_PASSWORD ister. Kaynak kimliği "2526:<durak>:<klasör adı>", sayfa adresi "t135-…":
 * tekrar çalıştırmada kopya üretmez, toplu silme işareti yukle.mjs ile aynıdır.
 */
import { readFile, writeFile, copyFile } from "node:fs/promises";

const argv = process.argv.slice(2);
const arg = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
const write = argv.includes("--yaz");
const planFile = arg("--plan");
const ledgerFile = arg("--kayit");
if (!planFile || !ledgerFile) throw new Error("--plan ve --kayit gerekli");
if (write && !argv.includes("--gercek"))
  throw new Error("Yazmak için --yaz --gercek gerekir (Yankı onayından sonra).");

const MARK = "t135-";
const SHORT = { 10: "UI/UX", 15: "Pixel Perfect", 17: "Webflow" };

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
    .replace(/^-+|-+$/g, "");
/** yukle.mjs ile aynı kural; sonda "-2" eki için yer bırakır. */
const sourceSlug = (stop, folder) =>
  slugify(`${MARK}${stop} ${folder}`).slice(0, 57).replace(/-+$/, "");
const sameSource = (slug, base) =>
  slug === base || (slug?.startsWith(`${base}-`) && /^\d+$/.test(slug.slice(base.length + 1)));

function buildPlan(items) {
  const used = new Set();
  const planned = items.map((item) => {
    let name = item.name;
    if (used.has(nameKey(name)))
      name = `${item.name} (${SHORT[item.atolye] ?? item.etiket.split(" · ").pop()})`;
    used.add(nameKey(name));
    return {
      ...item,
      product: name,
      ledger: `2526:${item.stop}:${item.klasor}`,
      slug: sourceSlug(item.stop, item.klasor),
    };
  });
  // Kendi kendini doğrulama: kimlik ve adres tekil, ad dolu, değerler sözlükte.
  const unique = (get) => new Set(planned.map(get)).size === planned.length;
  if (!unique((p) => p.ledger) || !unique((p) => p.slug) || !unique((p) => nameKey(p.product))) {
    throw new Error("Plan çakışıyor: kaynak, adres ya da ad tekil değil");
  }
  const ok = {
    category: ["web", "mobile", "ai", "blockchain", "tool_library", "other"],
    platform: ["web", "mobile", "desktop", "other"],
    source: ["sprint_case", "team_project", "partner_project"],
  };
  for (const p of planned) {
    for (const [field, values] of Object.entries(ok)) {
      if (!values.includes(p[field])) throw new Error(`${p.product}: geçersiz ${field}`);
    }
    if (!p.summary || !p.description) throw new Error(`${p.product}: özet ya da açıklama boş`);
  }
  return planned;
}

function dryRun(planned) {
  const by = {};
  for (const p of planned) by[p.atolye] = (by[p.atolye] ?? 0) + 1;
  console.log(`Ürün taslağı: ${planned.length}`, by);
  console.log(`Hesapsız üye: ${planned.reduce((n, p) => n + p.members.length, 0)}`);
  console.log(`Görsel (ayrı adım): ${planned.reduce((n, p) => n + p.images, 0)}`);
  console.log(`Adı değişenler (tekrar): ${planned.filter((p) => p.product !== p.name).length}`);
  for (const p of planned.filter((_, i) => [0, 14, planned.length - 1].includes(i))) {
    console.log(
      `  ${p.product} | ${p.kind} | ${p.category}/${p.platform}/${p.source} | üye ${p.members.length} | ${p.slug}`,
    );
  }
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
  if (!url || !key || !email || !password)
    throw new Error("Supabase adresi, anahtarı, T135_EMAIL ve T135_PASSWORD gerekli.");
  // Takılan istek sonsuza beklemesin: 60 sn sonra "timeout" hatası verir ve yeniden denenir.
  const client = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(60_000) }),
    },
  });
  check(await client.auth.signInWithPassword({ email, password }), "giriş");
  return client.schema("marketplace");
}

async function readProducts(db) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const page = check(
      await db
        .from("products")
        .select("id, name, slug")
        .eq("is_deleted", false)
        .order("id")
        .range(from, from + 999),
      "ürün listesi",
    );
    all.push(...page);
    if (page.length < 1000) return all;
  }
}

/** Sayfa adresi silinmiş bir kayıtta kaldıysa sonuna sayı ekler (yukle.mjs ile aynı). */
async function createProduct(db, p, teamId) {
  for (let n = 1; n <= 9; n += 1) {
    const response = await db.rpc("create_past_period_product", {
      p_name: p.product,
      p_summary: p.summary,
      p_description: p.description,
      p_category: p.category,
      p_platform: p.platform,
      p_source: p.source,
      p_slug: n === 1 ? p.slug : `${p.slug}-${n}`,
      p_maturity: "demo",
      p_team_id: teamId,
    });
    if (response.error?.code !== "23505") return check(response, "ürün")[0];
  }
  throw new Error("ürün: sayfa adresi için boş ek bulunamadı");
}

/** Geçici ağ ya da veritabanı hatası: statement timeout, bağlantı kopması. */
const TRANSIENT = /fetch failed|57014|timeout|ECONN|ETIMEDOUT/i;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function load(planned) {
  if (planned.some((p) => p.product.includes("[")))
    throw new Error("Onay bekleyen ad var (köşeli parantez); yazılmaz.");
  const db = await connect();
  const state = { past: new Set(), products: [] };
  const refresh = async () => {
    state.past = new Set(
      check(await db.rpc("list_past_period_product_ids"), "geçmiş ürün listesi"),
    );
    state.products = await readProducts(db);
  };
  await refresh();
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  await copyFile(ledgerFile, `${ledgerFile}.bak`);

  async function one(p) {
    const { past, products } = state;
    const mine =
      products.find((x) => x.id === ledger.products[p.ledger]) ??
      products.find((x) => past.has(x.id) && sameSource(x.slug, p.slug));
    let id = mine?.id;
    if (id) {
      p.result = "zaten vardı";
    } else if (products.some((x) => x.name && nameKey(x.name) === nameKey(p.product))) {
      p.result = "atlandı: aynı adlı kayıt var, dokunulmadı";
      return;
    } else {
      const [team] = check(
        await db.rpc("create_team", { p_name: p.name, p_is_active: false, p_period_ids: [] }),
        "ekip",
      );
      if (!team.already_exists) ledger.teams.push(team.id);
      id = (await createProduct(db, p, team.id)).id;
      products.push({ id, name: p.product, slug: p.slug });
      p.result = "taslak oluşturuldu";
    }
    ledger.products[p.ledger] = id;
    await writeFile(ledgerFile, JSON.stringify(ledger, null, 2));
    const guests = check(
      await db.from("product_guest_members").select("full_name").eq("product_id", id),
      "üye listesi",
    );
    const known = new Set(guests.map((g) => nameKey(g.full_name)));
    for (const member of p.members) {
      if (known.has(nameKey(member))) continue;
      check(
        await db.rpc("upsert_guest_member", { p_product_id: id, p_full_name: member }),
        "hesapsız üye",
      );
    }
  }

  let streak = 0;
  for (const p of planned) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        await one(p);
        streak = 0;
        break;
      } catch (error) {
        if (attempt === 3 || !TRANSIENT.test(error.message)) {
          p.result = `HATA: ${error.message}`;
          streak += 1;
          break;
        }
        await sleep(5000 * attempt);
        // Yazma sunucuda olmuş, yanıt kaybolmuş olabilir: tekrar denemeden önce güncel listeyi oku.
        await refresh().catch(() => {});
      }
    }
    if (streak >= 3) {
      console.log(
        "Üst üste 3 ürün hata verdi: veritabanı yanıt vermiyor, duruyorum. Tekrar çalıştırın.",
      );
      break;
    }
    await sleep(700);
  }
}

const planned = buildPlan(JSON.parse(await readFile(planFile, "utf8")));
if (!write) {
  dryRun(planned);
} else {
  await load(planned);
  const count = (s) => planned.filter((p) => p.result?.startsWith(s)).length;
  console.log(
    `Oluşturulan: ${count("taslak")}, zaten vardı: ${count("zaten")}, atlanan: ${count("atlandı")}, hata: ${count("HATA")}`,
  );
  for (const p of planned.filter(
    (x) => x.result?.startsWith("HATA") || x.result?.startsWith("atlandı"),
  ))
    console.log(`${p.slug} | ${p.result}`);
  if (count("HATA")) process.exitCode = 1;
}
