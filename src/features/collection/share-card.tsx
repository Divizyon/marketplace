import "server-only";
import { ImageResponse } from "next/og";
import { get_shared_collection, list_shared_products } from "./shared-collection";

/**
 * Paylaşım kartı, 1200×630 (T-131 · US-8.2.3). Her istekte yayındaki koleksiyondan üretilir; kapanan
 * koleksiyonda 404 döner. `no-store`: uygulama ve CDN saklamaz (showcase/cover-image-response ile aynı).
 *
 * `ImageResponse` CSS değişkeni okumaz; renkler DESIGN.md §3 açık tema değerleridir. Koleksiyon
 * kapağı için Storage kuralı henüz yok, kartta ilk ürünlerin kapakları gösterilir.
 */
export const SHARE_CARD_SIZE = { width: 1200, height: 630 };
const COVER_COUNT = 3;
const NO_STORE = { "Cache-Control": "no-store" };

export async function share_card_response(slug: string): Promise<Response> {
  const collection = await get_shared_collection(slug);
  if (!collection.ok) return new Response(null, { status: 503, headers: NO_STORE });
  if (!collection.data) return new Response(null, { status: 404, headers: NO_STORE });

  const contents = await list_shared_products(collection.data.id, COVER_COUNT);
  if (!contents.ok) return new Response(null, { status: 503, headers: NO_STORE });
  const covers = contents.data.products.flatMap((product) => product.cover ?? []);
  const { title, description } = collection.data;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 56,
        background: "#f7f8f9",
        color: "#111317",
        borderLeft: "16px solid #e1a041",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", fontSize: 26, color: "#4a4e55" }}>
          Divizyon Marketplace · Koleksiyon
        </div>
        <div
          style={{
            display: "block",
            fontSize: title.length > 40 ? 50 : 66,
            lineHeight: 1.1,
            lineClamp: 2,
          }}
        >
          {title}
        </div>
        {description ? (
          <div
            style={{
              display: "block",
              fontSize: 28,
              lineHeight: 1.4,
              color: "#4a4e55",
              lineClamp: 2,
            }}
          >
            {description}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 20 }}>
          {covers.map((cover, index) => (
            // ImageResponse içinde next/image çalışmaz; görsel veri olarak gömülüdür.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={index}
              src={cover}
              alt=""
              width={272}
              height={153}
              style={{ borderRadius: 18, border: "1px solid #d5d8dc" }}
            />
          ))}
        </div>
        <div style={{ display: "flex", fontSize: 30 }}>{`${contents.data.total} ürün`}</div>
      </div>
    </div>,
    { ...SHARE_CARD_SIZE, headers: NO_STORE },
  );
}
