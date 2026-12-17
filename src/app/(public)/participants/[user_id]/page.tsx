import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth/session";
import { parseProfileTab } from "@/features/participant-profile/components/ProfileTabs";
import { PublicProfile } from "@/features/participant-profile/components/PublicProfile";
import { parseBadgeParam } from "@/features/participant-profile/competencies";
import {
  getPublicProfile,
  getPublicProfilePage,
} from "@/features/participant-profile/public-queries";
import { PROFILE_SHARE_CARD_SIZE } from "@/features/participant-profile/share-card";
import { shareCardPath, shareCardVersion } from "@/features/participant-profile/share-card-version";
import { sendContactRequestAction } from "@/features/participant-profile/contact/actions";
import { getPublicProfileShortCode } from "@/features/participant-profile/share-kit/short-link";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

type Params = { params: Promise<{ user_id: string }> };
type Props = Params & {
  /**
   * Seçili sekme (T-112): `?tab=journey` "Yolculuk", diğer her değer "Profil".
   * Rozet filtresi (T-113): `?badge=role:frontend`; yalnızca "Profil" sekmesinde geçerlidir.
   */
  searchParams: Promise<{ tab?: string | string[]; badge?: string | string[] }>;
};

/**
 * Paylaşım önizlemesi (AC-7.1.1-05): ad, başlık ve fotoğraflı kart. Kartın adresi sürümlüdür
 * (`share-card/<sürüm>`, PO kararı 17 Ara): fotoğraf ya da kartta görünen bilgi değişince adres de
 * değişir, eskisi 404 verir. Botlar metadata'yı akış olmadan <head>'de alır. Sorgu sayfayla paylaşılır.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { user_id } = await params;
  const result = await getPublicProfile(user_id);
  if (!result.ok) return {};
  // Akış başlamadan 404: sayfa gövdesindeki notFound() Suspense içinde HTTP 200 ile döner.
  if (!result.data) notFound();
  const { name, surname, headline } = result.data;
  const title = `${name} ${surname}`.trim();
  const description = headline ?? undefined;
  const image = {
    url: shareCardPath(user_id.toLowerCase(), shareCardVersion(result.data)),
    ...PROFILE_SHARE_CARD_SIZE,
    alt: "Katılımcı profili paylaşım kartı",
  };
  return {
    title,
    description,
    openGraph: { title, description, type: "profile", images: [image] },
  };
}

/**
 * Herkese açık katılımcı profili (T-111). Oturum gerekmez; veri istek anında okunur. Kapalı profil
 * (AC-7.2.1-03), pasif hesap ve olmayan kimlik ortak 404 sayfasını açar; neden ayırt edilmez.
 */
export default function ParticipantProfilePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <ProfileContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ProfileContent({ params, searchParams }: Props) {
  const [{ user_id }, { tab, badge }] = await Promise.all([params, searchParams]);
  const active_tab = parseProfileTab(tab);
  const [result, session_user] = await Promise.all([
    getPublicProfilePage(user_id, active_tab === "profile" ? parseBadgeParam(badge) : null),
    getSessionUser(),
  ]);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (!result.data) notFound();
  const is_owner = session_user?.id === result.data.profile.user_id;
  const short_code = is_owner ? await getPublicProfileShortCode(result.data.profile.user_id) : null;
  return (
    <PublicProfile
      page={result.data}
      tab={active_tab}
      is_owner={is_owner}
      short_code={short_code}
      contact_action={sendContactRequestAction}
    />
  );
}
