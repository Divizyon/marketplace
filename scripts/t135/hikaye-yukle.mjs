/**
 * T-135: hikayeler.json'daki özet, açıklama, kategori, platform ve kaynağı geçmiş dönem TASLAKLARINA yazar.
 * Yalnız boş alana yazar; ekibin ya da Program Ekibinin yazdığını ezmez. Ad yalnız hikayeler.json'da
 * "name" varsa ve mevcut ad bozuksa (undefined / no name) değişir. Sayfa adresi (t135-…) hiçbir zaman değişmez.
 *   node --env-file=.env.local scripts/t135/hikaye-yukle.mjs          # yalnız listeler
 *   node --env-file=.env.local scripts/t135/hikaye-yukle.mjs --yaz
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const write = process.argv.includes("--yaz");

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

const stories = JSON.parse(await readFile(path.join(DIR, "hikayeler.json"), "utf8"));
const ledger = JSON.parse(await readFile(path.join(DIR, "veri", "kayit.json"), "utf8"));
const db = await connect();
const lines = [];
let changed = 0;

for (const [source, story] of Object.entries(stories)) {
  const id = ledger.products[source];
  if (!id) {
    lines.push(`${source}: kayıt defterinde yok, atlandı`);
    continue;
  }
  try {
    const [p] = check(
      await db
        .from("products")
        .select(
          "id, name, slug, status, summary, description, category, platform, source, partner_id, support_email, maturity, video_url, sprint_id, period_id, team_id, updated_at",
        )
        .eq("id", id)
        .eq("is_deleted", false),
      "ürün",
    );
    if (!p) throw new Error("ürün bulunamadı");
    if (p.status !== "draft") throw new Error(`taslak değil (${p.status}), dokunulmadı`);
    const textEmpty = !p.summary?.trim() && !p.description?.trim();
    const next = {
      name: story.name && /^(undefined|no name)$/i.test(p.name.trim()) ? story.name : p.name,
      summary: textEmpty ? story.summary : p.summary,
      description: textEmpty ? story.description : p.description,
      category: p.category ?? story.category ?? null,
      platform: p.platform ?? story.platform ?? null,
      source: p.source ?? story.source ?? null,
    };
    const diff = Object.keys(next).filter((k) => next[k] !== p[k]);
    if (diff.length === 0) {
      lines.push(`${p.name}: dolu, dokunulmadı`);
      continue;
    }
    if (write) {
      const tech = check(
        await db.from("product_technologies").select("technology_code").eq("product_id", id),
        "teknolojiler",
      ).map((t) => t.technology_code);
      const at = check(
        await db.rpc("update_past_period_product", {
          p_product_id: id,
          p_expected_updated_at: p.updated_at,
          p_name: next.name,
          p_summary: next.summary,
          p_description: next.description,
          p_category: next.category,
          p_platform: next.platform,
          p_source: next.source,
          p_slug: p.slug,
          p_partner_id: p.partner_id,
          p_support_email: p.support_email,
          p_maturity: p.maturity,
          p_video_url: p.video_url,
          p_technologies: tech,
          p_sprint_id: p.sprint_id,
          p_period_id: p.period_id,
          p_team_id: p.team_id,
        }),
        "güncelleme",
      );
      if (!at) throw new Error("kayıt arada değişmiş, tekrar çalıştırın");
      changed += 1;
    }
    lines.push(`${p.name}${next.name !== p.name ? ` → ${next.name}` : ""}: ${write ? "yazıldı" : "yazılacak"} (${diff.join(", ")})`);
  } catch (error) {
    lines.push(`${source}: HATA ${error.message}`);
  }
}

const report = [
  `# T-135 hikâye raporu`,
  "",
  write ? `Yazılan: ${changed}` : "Önizleme: hiçbir şey yazılmadı.",
  "",
  ...lines.map((l) => `- ${l}`),
].join("\n");
await writeFile(path.join(DIR, "veri", "hikaye-rapor.md"), `${report}\n`);
console.log(report);
if (lines.some((l) => l.includes("HATA"))) process.exitCode = 1;
