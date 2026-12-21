import "server-only";
import { ImageResponse } from "next/og";
import { createClient } from "@/lib/supabase/server";
import { initials } from "./avatar";
import { signAvatarKeys } from "@/shared/participant-profile/avatar-urls";
import { getPublicProfile } from "./public-queries";
import { isShareCardVersion, shareCardVersion } from "./share-card-version";

/**
 * Profil paylaşım kartı, 1200×630 (T-111 · AC-7.1.1-05). PO kararı (17 Ara): kartta ad, başlık ve
 * profil fotoğrafı.
 * 1. Fotoğraf yalnızca "Fotoğraf: Göster" açıksa girer (`public_profiles.avatar_url` kapalıyken boş);
 *    yoksa ya da alınamazsa varsayılan görsel: baş harfli avatar.
 * 2. Adres sürümlüdür (`share-card-version.ts`): istenen sürüm profilin güncel sürümü değilse 404.
 *    Kapalı ya da pasif profilde her sürüm 404 (`no-store`). 200 OK yanıtı `public, s-maxage=300`
 *    ile CDN'de 5 dk saklanır; profil kapanınca/yayından kalkınca en fazla 5 dk gecikir.
 *
 * `ImageResponse` CSS değişkeni okumaz; renkler DESIGN.md §3 açık tema değerleridir (koleksiyon kartı).
 * E-posta ve telefon hiç kullanılmaz.
 */
export const PROFILE_SHARE_CARD_SIZE = { width: 1200, height: 630 };
const CACHE_PUBLIC = { "Cache-Control": "public, s-maxage=300" } as const;
const NO_STORE = { "Cache-Control": "no-store" } as const;

/** Fotoğraf indirme sınırları: kart üretimi yavaş ya da büyük dosyada takılmaz. */
const PHOTO_TIMEOUT_MS = 5_000;
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
/** Kart çizici (satori) PNG ve JPEG okur. */
const PHOTO_TYPES = new Set(["image/png", "image/jpeg"]);

/** Avatar zemini: `--color-accent` %30 + `--color-card` karışımının açık tema değeri. */
const AVATAR_BG = "#f6e3c6";

/**
 * İmzalı adresten fotoğrafı indirir ve data URL'ye çevirir. Hata, zaman aşımı, büyük ya da
 * desteklenmeyen dosyada `null` döner; kart baş harflere düşer. Adres Storage'ın imzaladığı adrestir,
 * kullanıcı girdisi değildir.
 */
async function loadPhoto(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS),
    });
    const type = response.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (!response.ok || !PHOTO_TYPES.has(type)) return null;
    const length = Number(response.headers.get("content-length") ?? "0");
    if (length > PHOTO_MAX_BYTES) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > PHOTO_MAX_BYTES) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch (error) {
    console.error("[participant-profile] share card photo:", (error as Error).message);
    return null;
  }
}

export async function profile_share_card_response(
  user_id: string,
  version: string,
): Promise<Response> {
  if (!isShareCardVersion(version)) return new Response(null, { status: 404, headers: NO_STORE });

  const profile = await getPublicProfile(user_id);
  if (!profile.ok) return new Response(null, { status: 503, headers: NO_STORE });
  if (!profile.data) return new Response(null, { status: 404, headers: NO_STORE });
  if (shareCardVersion(profile.data) !== version) {
    return new Response(null, { status: 404, headers: NO_STORE });
  }

  const { name, surname, headline, avatar_url } = profile.data;
  const full_name = `${name} ${surname}`.trim();

  let photo: string | null = null;
  if (avatar_url) {
    const signed = await signAvatarKeys(await createClient(), [avatar_url]);
    const url = signed.get(avatar_url);
    if (url) photo = await loadPhoto(url);
  }

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 28,
        padding: 56,
        background: "#f7f8f9",
        color: "#111317",
        borderLeft: "16px solid #e1a041",
      }}
    >
      <div style={{ display: "flex", fontSize: 26, color: "#4a4e55" }}>
        Divizyon Marketplace · Katılımcı
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
        {photo ? (
          // Kart çizicisi (satori) yalnızca <img> okur; next/image burada geçerli değil.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt=""
            width={180}
            height={180}
            style={{ borderRadius: 9999, objectFit: "cover", flexShrink: 0 }}
          />
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 180,
              height: 180,
              flexShrink: 0,
              borderRadius: 9999,
              background: AVATAR_BG,
              fontSize: 64,
              fontWeight: 600,
            }}
          >
            {initials(name, surname)}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div
            style={{
              display: "block",
              fontSize: full_name.length > 24 ? 52 : 68,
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
                fontSize: 30,
                lineHeight: 1.4,
                color: "#4a4e55",
                lineClamp: 2,
              }}
            >
              {headline}
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    { ...PROFILE_SHARE_CARD_SIZE, headers: CACHE_PUBLIC },
  );
}
