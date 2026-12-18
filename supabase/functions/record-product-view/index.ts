// Ürün görüntülenme sayacı. Yalnız Next.js route handler'ı çağırır: paylaşılan sır başlığı ister.
// Dağıtım: `supabase functions deploy record-product-view --no-verify-jwt`
// Sır: `supabase secrets set PRODUCT_VIEW_SECRET=...` (Vercel'de aynı değer PRODUCT_VIEW_SECRET).
// SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY platformdan gelir; repoya anahtar yazılmaz.
import { createClient } from "npm:@supabase/supabase-js@2";

const SLUG = /^[a-z0-9-]{1,120}$/;

Deno.serve(async (req) => {
  const secret = Deno.env.get("PRODUCT_VIEW_SECRET");
  if (!secret || req.method !== "POST" || req.headers.get("x-view-secret") !== secret) {
    return new Response(null, { status: 401 });
  }
  const { slug } = await req.json().catch(() => ({}));
  if (typeof slug !== "string" || !SLUG.test(slug)) return new Response(null, { status: 400 });

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    {
      db: { schema: "marketplace" },
    },
  );
  // Yalnız yayındaki ürün (public_products) çözülür; bulunamazsa sessizce sayılmaz.
  const { data } = await db.from("public_products").select("id").eq("slug", slug).maybeSingle();
  if (data?.id) await db.rpc("record_product_view", { p_product_id: data.id });
  return new Response(null, { status: 204 });
});
