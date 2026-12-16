import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TeamPageView } from "@/features/showcase/team/components/TeamPageView";
import { get_public_team } from "@/features/showcase/team/queries";
import { TeamEditLink } from "@/features/team-identity/components/TeamEditLink";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await get_public_team(slug);
  if (!result.ok) return {};
  if (!result.data) return { title: "Ekip bulunamadı", robots: { index: false } };
  const { name: title, story } = result.data;
  const description = story ?? `${title} ekibinin ürünleri`;
  return { title, description, openGraph: { title, description, type: "website" } };
}

/** Ziyaretçiye açık ekip sayfası (T-118 · US-7.3.1). Oturum gerekmez; veri istek anında okunur. */
export default function TeamPage(props: PageProps) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <TeamContent {...props} />
    </Suspense>
  );
}

async function TeamContent({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const team = await get_public_team(slug);
  if (!team.ok) return <ErrorMessage message={team.error} />;
  // Açık ürünü olmayan ekibin sayfası yoktur (AC-7.3.1-04).
  if (!team.data) notFound();
  return (
    <TeamPageView
      team={team.data}
      params={await searchParams}
      actions={
        <Suspense fallback={null}>
          <TeamEditLink team_id={team.data.id} />
        </Suspense>
      }
    />
  );
}
