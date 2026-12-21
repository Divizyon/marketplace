import "server-only";
import { ImageResponse } from "next/og";
import { qr_svg } from "@/shared/qr/qr";
import { initials } from "../avatar";
import { getProfileCardData, type ProfileCardData } from "./card-data";
import { PROFILE_CARD_DIMENSIONS, parseProfileCardSize, type ProfileCardSize } from "./paths";
import { buildProfileShortUrl, resolveSiteOrigin } from "./short-link";

const CACHE_PUBLIC = { "Cache-Control": "public, s-maxage=300" } as const;
const NO_STORE = { "Cache-Control": "no-store" } as const;
/** Avatar zemini: `--color-accent` %30 + `--color-card` karışımının açık tema değeri (DESIGN.md). */
const AVATAR_BG = "#f6e3c6";

export type ProfileCardLayout = {
  size: ProfileCardSize;
  width: number;
  height: number;
  padding: number;
  accentBorder: number;
  innerWidth: number;
  leftColumnWidth: number;
  avatarSize: number;
  profileGap: number;
  nameMaxWidth: number;
  nameFontSize: number;
  qrSize: number;
  qrBoxPadding: number;
  qrBoxBorder: number;
  qrBoxGap: number;
  qrBoxWidth: number;
  qrLabelMaxWidth: number;
  mainGap: number;
};

function computeNameFontSize(fullName: string, size: ProfileCardSize): number {
  const length = fullName.trim().length;
  if (size === "square") {
    if (length <= 18) return 58;
    if (length <= 28) return 48;
    if (length <= 40) return 38;
    return 32;
  }
  if (length <= 16) return 52;
  if (length <= 24) return 44;
  if (length <= 34) return 36;
  return 30;
}

/**
 * Kart ölçülerinden (1080×1080 veya 1200×630) yerleşim genişliklerini hesaplar.
 * QR + kenar boşlukları ve ad sütunu kart sınırlarını hiçbir URL ya da ad uzunluğunda aşmaz.
 */
export function computeProfileCardLayout(
  size: ProfileCardSize,
  fullName: string,
): ProfileCardLayout {
  const { width, height } = PROFILE_CARD_DIMENSIONS[size];
  const nameFontSize = computeNameFontSize(fullName, size);

  if (size === "square") {
    const padding = 64;
    const accentBorder = 18;
    const innerWidth = width - padding * 2;
    const avatarSize = 184;
    const profileGap = 36;
    const nameMaxWidth = innerWidth - avatarSize - profileGap;
    const qrSize = 220;
    const qrBoxPadding = 28;
    const qrBoxBorder = 2;
    const qrBoxGap = 24;
    const qrBoxWidth = innerWidth;
    const qrLabelMaxWidth = qrBoxWidth - qrBoxPadding * 2 - qrBoxBorder * 2 - qrSize - qrBoxGap;

    return {
      size,
      width,
      height,
      padding,
      accentBorder,
      innerWidth,
      leftColumnWidth: innerWidth,
      avatarSize,
      profileGap,
      nameMaxWidth,
      nameFontSize,
      qrSize,
      qrBoxPadding,
      qrBoxBorder,
      qrBoxGap,
      qrBoxWidth,
      qrLabelMaxWidth,
      mainGap: 0,
    };
  }

  const padding = 56;
  const accentBorder = 16;
  const innerWidth = width - accentBorder - padding * 2;
  const mainGap = 40;
  const qrSize = 240;
  const qrBoxPadding = 24;
  const qrBoxBorder = 2;
  const qrBoxGap = 16;
  const qrBoxWidth = qrSize + qrBoxPadding * 2 + qrBoxBorder * 2;
  const leftColumnWidth = innerWidth - mainGap - qrBoxWidth;
  const avatarSize = 152;
  const profileGap = 32;
  const nameMaxWidth = leftColumnWidth - avatarSize - profileGap;

  return {
    size,
    width,
    height,
    padding,
    accentBorder,
    innerWidth,
    leftColumnWidth,
    avatarSize,
    profileGap,
    nameMaxWidth,
    nameFontSize,
    qrSize,
    qrBoxPadding,
    qrBoxBorder,
    qrBoxGap,
    qrBoxWidth,
    qrLabelMaxWidth: qrSize,
    mainGap,
  };
}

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
  const layout = computeProfileCardLayout(size, fullName);

  if (size === "square") {
    return (
      <div
        style={{
          width: layout.width,
          height: layout.height,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: layout.padding,
          background: "#f7f8f9",
          color: "#111317",
          borderTop: `${layout.accentBorder}px solid #e1a041`,
        }}
      >
        <div style={{ display: "flex", fontSize: 28, color: "#4a4e55" }}>
          Divizyon Marketplace · Katılımcı
        </div>

        <div
          style={{ display: "flex", flexDirection: "column", gap: 28, width: layout.innerWidth }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: layout.profileGap }}>
            <AvatarBlock
              name={data.name}
              surname={data.surname}
              photo={data.photo_data_url}
              size={layout.avatarSize}
            />
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 14,
                flex: 1,
                minWidth: 0,
                maxWidth: layout.nameMaxWidth,
              }}
            >
              <div
                style={{
                  display: "block",
                  width: layout.nameMaxWidth,
                  fontSize: layout.nameFontSize,
                  fontWeight: 700,
                  lineHeight: 1.15,
                  wordBreak: "break-word",
                  lineClamp: 2,
                }}
              >
                {fullName}
              </div>
              {data.headline ? (
                <div
                  style={{
                    display: "block",
                    width: layout.nameMaxWidth,
                    fontSize: 30,
                    lineHeight: 1.35,
                    color: "#4a4e55",
                    wordBreak: "break-word",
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
            width: layout.qrBoxWidth,
            gap: layout.qrBoxGap,
            padding: layout.qrBoxPadding,
            borderRadius: 20,
            background: "#ffffff",
            border: `${layout.qrBoxBorder}px solid #e2e5ea`,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              flex: 1,
              minWidth: 0,
              maxWidth: layout.qrLabelMaxWidth,
              overflow: "hidden",
            }}
          >
            <div style={{ display: "flex", fontSize: 24, color: "#4a4e55" }}>
              Profili açmak için okut
            </div>
            <div
              style={{
                display: "block",
                width: layout.qrLabelMaxWidth,
                fontSize: 24,
                fontWeight: 600,
                lineHeight: 1.3,
                color: "#111317",
                wordBreak: "break-all",
              }}
            >
              {shortLabel}
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrSrc}
            alt=""
            width={layout.qrSize}
            height={layout.qrSize}
            style={{ flexShrink: 0 }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width: layout.width,
        height: layout.height,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "stretch",
        gap: layout.mainGap,
        padding: layout.padding,
        background: "#f7f8f9",
        color: "#111317",
        borderLeft: `${layout.accentBorder}px solid #e1a041`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: layout.leftColumnWidth,
          flex: 1,
          minWidth: 0,
        }}
      >
        <div style={{ display: "flex", fontSize: 24, color: "#4a4e55" }}>
          Divizyon Marketplace · Katılımcı
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: layout.profileGap }}>
          <AvatarBlock
            name={data.name}
            surname={data.surname}
            photo={data.photo_data_url}
            size={layout.avatarSize}
          />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
              flex: 1,
              minWidth: 0,
              maxWidth: layout.nameMaxWidth,
            }}
          >
            <div
              style={{
                display: "block",
                width: layout.nameMaxWidth,
                fontSize: layout.nameFontSize,
                fontWeight: 700,
                lineHeight: 1.15,
                wordBreak: "break-word",
                lineClamp: 2,
              }}
            >
              {fullName}
            </div>
            {data.headline ? (
              <div
                style={{
                  display: "block",
                  width: layout.nameMaxWidth,
                  fontSize: 26,
                  lineHeight: 1.35,
                  color: "#4a4e55",
                  wordBreak: "break-word",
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
          width: layout.qrBoxWidth,
          gap: layout.qrBoxGap,
          padding: layout.qrBoxPadding,
          borderRadius: 20,
          background: "#ffffff",
          border: `${layout.qrBoxBorder}px solid #e2e5ea`,
          flexShrink: 0,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qrSrc}
          alt=""
          width={layout.qrSize}
          height={layout.qrSize}
          style={{ flexShrink: 0 }}
        />
        <div
          style={{
            display: "block",
            width: layout.qrLabelMaxWidth,
            fontSize: 18,
            fontWeight: 600,
            lineHeight: 1.25,
            color: "#4a4e55",
            textAlign: "center",
            wordBreak: "break-all",
          }}
        >
          {shortLabel}
        </div>
      </div>
    </div>
  );
}

/**
 * İndirilebilir profil paylaşım kartı yanıtı (T-116 · AC-7.2.4-01..03).
 * - Desteklenen boyutlar: `square` (1080×1080) ve `landscape` (1200×630).
 * - 200 OK yanıtı `public, s-maxage=300` ile CDN'de 5 dk saklanır; profil kapanınca en fazla 5 dk
 *   gecikir. 400, 404 ve 503 yanıtları `no-store` ile döner.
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
      ...CACHE_PUBLIC,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
