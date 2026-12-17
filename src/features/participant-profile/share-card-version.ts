import { createHash } from "node:crypto";
import { participantProfilePath } from "./paths";

/** Kartta görünen alanlar: sürüm yalnızca bunlardan türer. */
export type ShareCardFields = {
  name: string;
  surname: string;
  headline: string | null;
  /** `public_profiles.avatar_url`: `show_photo` kapalıysa görünüm `null` döner. */
  avatar_url: string | null;
};

const VERSION_PATTERN = /^[0-9a-f]{16}$/;

/**
 * Paylaşım kartının sürümü (T-111 · AC-7.1.1-04, PO kararı 17 Ara · koşul 2). Kartta görünen alanların
 * özetidir: fotoğraf değişince (yeni dosya adı), gizlenince (`avatar_url` boş) ya da ad/başlık değişince
 * adres değişir ve eski adres 404 verir. Profil kapanınca ya da hesap pasifleşince görünüm satır
 * döndürmez, her sürüm 404'tür. Gizli bilgi içermez; dosya adı özetin içinde kalır, adreste görünmez.
 */
export function shareCardVersion(fields: ShareCardFields): string {
  return createHash("sha256")
    .update(JSON.stringify([fields.name, fields.surname, fields.headline, fields.avatar_url]))
    .digest("hex")
    .slice(0, 16);
}

export function isShareCardVersion(value: string): boolean {
  return VERSION_PATTERN.test(value);
}

/** Kartın sürümlü adresi; `og:image` buradan verilir. */
export function shareCardPath(user_id: string, version: string): string {
  return `${participantProfilePath(user_id)}/share-card/${version}`;
}
