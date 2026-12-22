import { cookies } from "next/headers";
import { countProductSave } from "@/features/showcase/save-count";

const SLUG = /^[a-z0-9-]{1,120}$/;
const DAY = 60 * 60 * 24;

/**
 * Ürün kaydetme sayacı (T-163, vitrin önerisi; ödül/puan değil). Aynı tarayıcıdan ürün başına günde bir
 * artış: çerez. Server action değil: action içinde çerez yazmak ürün sayfasını yeniden çizdirir.
 * shortcut: çerezsiz istemci (curl) sınırı aşar, kötüye kullanım görülürse IP başına hız sınırı ekle.
 */
export async function POST(req: Request) {
  const done = new Response(null, { status: 204 });
  const body: unknown = await req.json().catch(() => null);
  const slug = (body as { slug?: unknown } | null)?.slug;
  if (typeof slug !== "string" || !SLUG.test(slug)) return done;

  const jar = await cookies();
  const name = `ps-${slug}`;
  if (jar.has(name)) return done;
  // Sayılmayan (hata, yayında değil) istek çerez yazmaz: sonraki deneme sayılabilir.
  if (await countProductSave(slug)) {
    jar.set(name, "1", { maxAge: DAY, httpOnly: true, sameSite: "lax", secure: true, path: "/" });
  }
  return done;
}
