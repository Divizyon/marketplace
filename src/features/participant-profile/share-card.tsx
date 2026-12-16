import "server-only";
import { ImageResponse } from "next/og";
import { getPublicProfile } from "./public-queries";

/**
 * Profil paylaşım kartı, 1200×630 (T-111 · AC-7.1.1-04). Her istekte profilden üretilir; kapalı ya da
 * pasif profilde 404 döner. `no-store`: profil kapatılınca eski kart dolaşmaz (koleksiyon kartıyla aynı).
 *
 * `ImageResponse` CSS değişkeni okumaz; renkler DESIGN.md §3 açık tema değerleridir (koleksiyon kartı).
 * Fotoğraf yok: `avatars` bucket'ı ziyaretçiye kapalı. E-posta ve telefon hiç kullanılmaz.
 */
export const PROFILE_SHARE_CARD_SIZE = { width: 1200, height: 630 };
const NO_STORE = { "Cache-Control": "no-store" };

export async function profile_share_card_response(user_id: string): Promise<Response> {
  const profile = await getPublicProfile(user_id);
  if (!profile.ok) return new Response(null, { status: 503, headers: NO_STORE });
  if (!profile.data) return new Response(null, { status: 404, headers: NO_STORE });

  const { name, surname, headline } = profile.data;
  const full_name = `${name} ${surname}`.trim();

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 20,
        padding: 56,
        background: "#f7f8f9",
        color: "#111317",
        borderLeft: "16px solid #e1a041",
      }}
    >
      <div style={{ display: "flex", fontSize: 26, color: "#4a4e55" }}>
        Divizyon Marketplace · Katılımcı
      </div>
      <div
        style={{
          display: "block",
          fontSize: full_name.length > 30 ? 56 : 72,
          lineHeight: 1.1,
          lineClamp: 2,
        }}
      >
        {full_name}
      </div>
      {headline ? (
        <div
          style={{
            display: "block",
            fontSize: 32,
            lineHeight: 1.4,
            color: "#4a4e55",
            lineClamp: 2,
          }}
        >
          {headline}
        </div>
      ) : null}
    </div>,
    { ...PROFILE_SHARE_CARD_SIZE, headers: NO_STORE },
  );
}
