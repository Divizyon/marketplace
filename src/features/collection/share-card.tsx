import "server-only";
import { ImageResponse } from "next/og";
import {
  get_shared_collection,
  list_shared_products,
  read_collection_cover_data,
} from "./shared-collection";

/**
 * Paylaşım kartı, 1200×630 (T-131 · US-8.2.3). Her istekte yayındaki koleksiyondan üretilir; kapanan
 * koleksiyonda 404 döner. `public, s-maxage=300`: 200 OK yanıtı CDN'de 5 dk saklanır, koleksiyon
 * kapanınca en fazla 5 dk gecikir. 404 ve 503 yanıtları `no-store` ile döner.
 *
 * `ImageResponse` CSS değişkeni okumaz; renkler DESIGN.md §3 açık tema değerleridir. Koleksiyonun
 * kapağı varsa kartta o, yoksa ya da okunamazsa ilk ürünlerin kapakları gösterilir (AC-8.2.3-01).
 */
export const SHARE_CARD_SIZE = { width: 1200, height: 630 };
const COVER_COUNT = 3;
const CACHE_PUBLIC = { "Cache-Control": "public, s-maxage=300" } as const;
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function share_card_response(slug: string): Promise<Response> {
  const collection = await get_shared_collection(slug);
  if (!collection.ok) return new Response(null, { status: 503, headers: NO_STORE });
  if (!collection.data) return new Response(null, { status: 404, headers: NO_STORE });

  const [contents, collection_cover] = await Promise.all([
    list_shared_products(collection.data.id, COVER_COUNT),
    collection.data.cover_path ? read_collection_cover_data(collection.data.cover_path) : null,
  ]);
  if (!contents.ok) return new Response(null, { status: 503, headers: NO_STORE });
  const covers = collection_cover
    ? [collection_cover]
    : contents.data.products.flatMap((product) => product.cover ?? []);
  // Tek kapak (koleksiyonun kendisi) daha büyük çizilir; ikisi de 16:9.
  const cover_size = collection_cover ? { width: 480, height: 270 } : { width: 272, height: 153 };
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
              width={cover_size.width}
              height={cover_size.height}
              style={{ borderRadius: 18, border: "1px solid #d5d8dc" }}
            />
          ))}
        </div>
        <div style={{ display: "flex", fontSize: 30 }}>{`${contents.data.total} ürün`}</div>
      </div>
    </div>,
    { ...SHARE_CARD_SIZE, headers: CACHE_PUBLIC },
  );
}
