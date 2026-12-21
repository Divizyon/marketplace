/**
 * T-173: geçmiş dönem işareti ile güncel dönem çelişkisini salt okunur tarar. Yazmaz, kişi adı basmaz.
 *   read -p "E-posta: " T135_EMAIL && read -s -p "Şifre: " T135_PASSWORD && export T135_EMAIL T135_PASSWORD
 *   node --env-file=.env.local scripts/t135/donem-tarama.mjs
 */
const { createClient } = await import("@supabase/supabase-js");
const {
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  T135_EMAIL: email,
  T135_PASSWORD: password,
} = process.env;
const check = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.code ?? ""} ${error.message}`);
  return data;
};
const client = createClient(url, key, { auth: { persistSession: false } });
// dev auth ara sıra 522 verir (Cloudflare zaman aşımı); kimlik hatası değildir, 3 kez dene.
for (let attempt = 1; ; attempt++) {
  const res = await client.auth.signInWithPassword({ email, password });
  if (!res.error) break;
  if (attempt === 3 || (res.error.status ?? 0) < 500) check(res, "giriş");
  await new Promise((r) => setTimeout(r, 3000));
}
const db = client.schema("marketplace");

const periods = check(await db.rpc("list_periods"), "dönemler");
const period_by_id = new Map(periods.map((p) => [p.id, p]));
console.log("Dönemler:");
for (const p of periods)
  console.log(`  ${p.is_current ? "*" : " "} ${p.name}  ${p.starts_on} → ${p.ends_on}`);

const past = new Set(
  check(await db.rpc("list_past_period_product_ids"), "geçmiş işaretli ürünler"),
);
const products = check(
  await db
    .from("products")
    .select("id, name, slug, status, period_id, team_id, updated_at")
    .eq("is_deleted", false),
  "ürünler",
);
const teams = new Map(
  check(await db.from("teams").select("id, name, is_active"), "ekipler").map((t) => [t.id, t]),
);

const rows = products
  .filter((p) => past.has(p.id) || teams.get(p.team_id)?.is_active === false)
  .map((p) => ({
    ad: p.name,
    slug: p.slug,
    durum: p.status,
    dönem: period_by_id.get(p.period_id)?.name ?? "—",
    dönem_güncel: period_by_id.get(p.period_id)?.is_current === true,
    geçmiş_işaret: past.has(p.id),
    ekip: teams.get(p.team_id)?.name ?? "—",
    ekip_pasif: teams.get(p.team_id)?.is_active === false,
  }));

console.log(
  `\nYönettiğim Ürünler kapsamı: ${rows.length} ürün (geçmiş işaretli ${rows.filter((r) => r.geçmiş_işaret).length})`,
);
console.log("\nÇELİŞKİ (geçmiş işaretli VE güncel dönem):");
console.table(rows.filter((r) => r.geçmiş_işaret && r.dönem_güncel));
console.log("\nGüncel dönemde olup yalnız Pasif ekip yüzünden listelenenler:");
console.table(rows.filter((r) => !r.geçmiş_işaret && r.dönem_güncel));
console.log("\nİstenen iki ürün:");
console.table(rows.filter((r) => /paranormal vah|masks of jungle/i.test(r.ad)));
