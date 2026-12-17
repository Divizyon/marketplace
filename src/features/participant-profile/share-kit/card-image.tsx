import "server-only";
import { ImageResponse } from "next/og";
import { qr_svg } from "@/shared/qr/qr";
import { initials } from "../avatar";
import { getProfileCardData, type ProfileCardData } from "./card-data";
import {
  PROFILE_CARD_DIMENSIONS,
  parseProfileCardSize,
  type ProfileCardSize,
} from "./paths";
import { buildProfileShortUrl, resolveSiteOrigin } from "./short-link";

const NO_STORE = { "Cache-Control": "no-store" };
/** Avatar zemini: `--color-accent` %30 + `--color-card` karışımının açık tema değeri (DESIGN.md). */
const AVATAR_BG = "#f6e3c6";

function qrDataUrl(url: string): string {
  const svg = qr_svg(url);
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

function AvatarBlock({
  name,
  surname,
  photo,
  size,
}: {
  name: string;
  surname: string;
  photo: string | null;
  size: number;
}) {
  if (photo) {
    return (
      // Kart çizicisi (satori) yalnızca <img> okur; next/image burada geçerli değil.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt=""
        width={size}
        height={size}
        style={{ borderRadius: 9999, objectFit: "cover", flexShrink: 0 }}
      />
    );
  }
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: 9999,
        background: AVATAR_BG,
        fontSize: Math.round(size * 0.36),
        fontWeight: 600,
      }}
    >
      {initials(name, surname)}
    </div>
  );
}

function renderCardMarkup(
  data: ProfileCardData,
  size: ProfileCardSize,
  shortUrl: string,
  qrSrc: string,
) {
  const fullName = `${data.name} ${data.surname}`.trim();
  const shortLabel = shortUrl.replace(/^https?:\/\//, "");
  const featuredText =
    data.featured_count > 0 ? `${data.featured_count} öne çıkan ürün` : "Divizyon katılımcısı";

  if (size === "square") {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: "#f7f8f9",
          color: "#111317",
          borderTop: "18px solid #e1a041",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, color: "#4a4e55" }}>
          Divizyon Marketplace · Katılımcı
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
            <AvatarBlock
              name={data.name}
              surname={data.surname}
              photo={data.photo_data_url}
              size={184}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
              <div
                style={{
                  display: "block",
                  fontSize: fullName.length > 22 ? 48 : 60,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  lineClamp: 2,
                }}
              >
                {fullName}
              </div>
              {data.headline ? (
                <div
                  style={{
                    display: "block",
                    fontSize: 30,
                    lineHeight: 1.35,
                    color: "#4a4e55",
                    lineClamp: 2,
                  }}
                >
                  {data.headline}
                </div>
              ) : null}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              padding: "12px 22px",
              borderRadius: 9999,
              background: "#eceef1",
              color: "#111317",
              fontSize: 26,
              fontWeight: 600,
            }}
          >
            {featuredText}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: 28,
            borderRadius: 20,
            background: "#ffffff",
            border: "2px solid #e2e5ea",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
            <div style={{ display: "flex", fontSize: 24, color: "#4a4e55" }}>
              Profili açmak için okut
            </div>
            <div style={{ display: "flex", fontSize: 28, fontWeight: 600, color: "#111317" }}>
              {shortLabel}
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrSrc} alt="" width={220} height={220} style={{ flexShrink: 0 }} />
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "stretch",
        gap: 40,
        padding: 56,
        background: "#f7f8f9",
        color: "#111317",
        borderLeft: "16px solid #e1a041",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          flex: 1,
          minWidth: 0,
        }}
      >
        <div style={{ display: "flex", fontSize: 24, color: "#4a4e55" }}>
          Divizyon Marketplace · Katılımcı
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 32 }}>
          <AvatarBlock
            name={data.name}
            surname={data.surname}
            photo={data.photo_data_url}
            size={152}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            <div
              style={{
                display: "block",
                fontSize: fullName.length > 22 ? 44 : 56,
                fontWeight: 700,
                lineHeight: 1.1,
                lineClamp: 2,
              }}
            >
              {fullName}
            </div>
            {data.headline ? (
              <div
                style={{
                  display: "block",
                  fontSize: 26,
                  lineHeight: 1.35,
                  color: "#4a4e55",
                  lineClamp: 2,
                }}
              >
                {data.headline}
              </div>
            ) : null}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            padding: "10px 20px",
            borderRadius: 9999,
            background: "#eceef1",
            color: "#111317",
            fontSize: 24,
            fontWeight: 600,
          }}
        >
          {featuredText}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 24,
          borderRadius: 20,
          background: "#ffffff",
          border: "2px solid #e2e5ea",
          flexShrink: 0,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrSrc} alt="" width={240} height={240} />
        <div style={{ display: "flex", fontSize: 20, fontWeight: 600, color: "#4a4e55" }}>
          {shortLabel}
        </div>
      </div>
    </div>
  );
}

/**
 * İndirilebilir profil paylaşım kartı yanıtı (T-116 · AC-7.2.4-01..03).
 * - Desteklenen boyutlar: `square` (1080×1080) ve `landscape` (1200×630).
 * - Kapalı, pasif veya olmayan profilde 404 (`no-store`).
 * - Yalnız `public_profiles` / `public_profile_products` verisini kullanır (T-110 gizlilik uyumlu).
 */
export async function profileCardResponse(
  userId: string,
  rawSize: string | null,
  requestUrl?: string,
): Promise<Response> {
  const size = parseProfileCardSize(rawSize);
  if (!size) {
    return new Response("Geçersiz kart boyutu.", { status: 400, headers: NO_STORE });
  }

  const result = await getProfileCardData(userId);
  if (!result.ok) {
    return new Response(null, { status: 503, headers: NO_STORE });
  }
  if (!result.data) {
    return new Response(null, { status: 404, headers: NO_STORE });
  }

  const origin = await resolveSiteOrigin(requestUrl);
  const shortUrl = buildProfileShortUrl(origin, result.data.short_code);
  const qrSrc = qrDataUrl(shortUrl);
  const dimensions = PROFILE_CARD_DIMENSIONS[size];
  const filename = `profil-karti-${dimensions.width}x${dimensions.height}.png`;

  return new ImageResponse(renderCardMarkup(result.data, size, shortUrl, qrSrc), {
    ...dimensions,
    headers: {
      ...NO_STORE,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
