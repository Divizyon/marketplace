import { cookies } from "next/headers";
import { env } from "@/lib/env";

const SLUG = /^[a-z0-9-]{1,120}$/;
const DAY = 60 * 60 * 24;

/**
 * Ürün görüntülenme sayacı (vitrin önerisi, ödül/puan değil). Artırma sunucudan, Edge Function
 * `record-product-view` üzerinden yapılır; veritabanında anon'a yazma yetkisi yoktur. Aynı tarayıcıdan
 * günde bir artış: çerez. Sır tanımlı değilse hiçbir şey saymaz, sayfa etkilenmez.
 * shortcut: çerezsiz istemci (curl) sınırı aşar, kötüye kullanım görülürse IP başına hız sınırı ekle.
 */
export async function POST(req: Request) {
  const { slug } = await req.json().catch(() => ({}));
  const secret = process.env.PRODUCT_VIEW_SECRET;
  if (typeof slug !== "string" || !SLUG.test(slug) || !secret) {
    return new Response(null, { status: 204 });
  }
  const jar = await cookies();
  const name = `pv-${slug}`.slice(0, 120);
  if (jar.has(name)) return new Response(null, { status: 204 });
  jar.set(name, "1", { maxAge: DAY, httpOnly: true, sameSite: "lax", secure: true, path: "/" });

  await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/record-product-view`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-view-secret": secret },
    body: JSON.stringify({ slug }),
  }).catch(() => undefined);
  return new Response(null, { status: 204 });
}
