/**
 * T-135: Drive klasörünü etiketli kontak sayfalarına çevirir (hikâye yazımı için görsel özet).
 * Yazmaz, yüklemez: yalnız veri/montaj/ altına .jpg üretir.
 *   node scripts/t135/montaj.mjs <indirilen klasör>
 */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "veri", "montaj");
const IMAGE = /\.(jpe?g|png|webp)$/i;
const [root] = process.argv.slice(2);
if (!root) throw new Error("Kullanım: node scripts/t135/montaj.mjs <klasör>");

const TILE_W = 240;
const TILE_H = 150;
const PER_ROW = 6;
const LEAVES_PER_SHEET = 8;

async function leaves(dir, parts = []) {
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile() && IMAGE.test(e.name))
    .map((e) => e.name)
    .sort();
  if (files.length) found.push({ parts, files: files.map((f) => path.join(dir, f)) });
  for (const e of entries.filter((x) => x.isDirectory())) {
    found.push(...(await leaves(path.join(dir, e.name), [...parts, e.name])));
  }
  return found;
}

const esc = (t) =>
  t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const slug = (t) =>
  t
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

async function row(leaf) {
  const shown = leaf.files.slice(0, PER_ROW);
  const tiles = await Promise.all(
    shown.map(async (file) => ({
      input: await sharp(file)
        .rotate()
        .flatten({ background: "#fff" })
        .resize(TILE_W - 6, TILE_H - 6, { fit: "contain", background: "#222" })
        .jpeg({ quality: 70 })
        .toBuffer(),
    })),
  );
  const label = `${leaf.parts.slice(1).join(" / ") || leaf.parts[0]} (${leaf.files.length} görsel)`;
  const height = TILE_H + 22;
  const svg = Buffer.from(
    `<svg width="${TILE_W * PER_ROW}" height="22"><rect width="100%" height="22" fill="#000"/><text x="6" y="16" font-size="14" font-family="sans-serif" fill="#fff">${esc(label.slice(0, 120))}</text></svg>`,
  );
  return sharp({
    create: { width: TILE_W * PER_ROW, height, channels: 3, background: "#222" },
  })
    .composite([
      { input: svg, top: 0, left: 0 },
      ...tiles.map((t, i) => ({ ...t, top: 22 + 3, left: i * TILE_W + 3 })),
    ])
    .jpeg({ quality: 70 })
    .toBuffer();
}

await mkdir(OUT, { recursive: true });
const all = (await leaves(path.resolve(root))).sort((a, b) =>
  a.parts.join("/").localeCompare(b.parts.join("/"), "tr"),
);
const byEvent = new Map();
for (const leaf of all) {
  const event = leaf.parts[1] ?? leaf.parts[0] ?? "kok";
  byEvent.set(event, [...(byEvent.get(event) ?? []), leaf]);
}
let sheets = 0;
for (const [event, list] of byEvent) {
  for (let i = 0; i < list.length; i += LEAVES_PER_SHEET) {
    const rows = await Promise.all(list.slice(i, i + LEAVES_PER_SHEET).map(row));
    const metas = await Promise.all(rows.map((r) => sharp(r).metadata()));
    let top = 0;
    const layers = rows.map((input, k) => {
      const layer = { input, top, left: 0 };
      top += metas[k].height;
      return layer;
    });
    const name = `${slug(event.slice(0, 40))}-${String(i / LEAVES_PER_SHEET + 1).padStart(2, "0")}.jpg`;
    await sharp({
      create: { width: TILE_W * PER_ROW, height: top, channels: 3, background: "#000" },
    })
      .composite(layers)
      .jpeg({ quality: 72 })
      .toFile(path.join(OUT, name));
    sheets += 1;
  }
}
await writeFile(
  path.join(OUT, "liste.txt"),
  all.map((l) => `${l.parts.join("/")}\t${l.files.length}`).join("\n"),
);
console.log(`${all.length} klasör, ${sheets} kontak sayfası: ${OUT}`);
