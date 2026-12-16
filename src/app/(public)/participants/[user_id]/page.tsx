import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { parseProfileTab } from "@/features/participant-profile/components/ProfileTabs";
import { PublicProfile } from "@/features/participant-profile/components/PublicProfile";
import {
  getPublicProfile,
  getPublicProfilePage,
} from "@/features/participant-profile/public-queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

type Params = { params: Promise<{ user_id: string }> };
type Props = Params & {
  /** Seçili sekme (T-112): `?tab=journey` "Yolculuk", diğer her değer "Profil". */
  searchParams: Promise<{ tab?: string | string[] }>;
};

/**
 * Paylaşım önizlemesi (AC-7.1.1-04): ad ve başlık; görsel aynı klasördeki `opengraph-image.tsx`.
 * Botlar metadata'yı akış olmadan <head>'de alır. Sorgu sayfayla paylaşılır (`cache`).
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
  return { title, description, openGraph: { title, description, type: "profile" } };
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
  const [{ user_id }, { tab }] = await Promise.all([params, searchParams]);
  const result = await getPublicProfilePage(user_id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (!result.data) notFound();
  return <PublicProfile page={result.data} tab={parseProfileTab(tab)} />;
}
