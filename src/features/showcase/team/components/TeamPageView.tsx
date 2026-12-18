import type { ReactNode } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import { parse_team_query, type RawParams } from "../links";
import {
  get_team_summary,
  list_team_members,
  list_team_periods,
  list_team_products,
  sign_team_images,
} from "../queries";
import type { PublicTeam } from "../types";
import { TeamHeader } from "./TeamHeader";
import { TeamMembers } from "./TeamMembers";
import { TeamProducts } from "./TeamProducts";
import { TeamSummary } from "./TeamSummary";
import { TeamTimeline } from "./TeamTimeline";

/**
 * Ekip sayfasının verisi ve bölümleri (T-118, T-120). Bir bölüm okunamazsa yalnız o bölüm hata
 * gösterir, sayfanın kalanı açılır. Dönem filtresi ekibin dönemleriyle doğrulandığı için ürünler
 * dönemlerden sonra okunur.
 */
export async function TeamPageView({
  team,
  params,
  actions,
}: {
  team: PublicTeam;
  params: RawParams;
  actions?: ReactNode;
}) {
  const [images, periods_result, summary, members] = await Promise.all([
    sign_team_images(team),
    list_team_periods(team.id),
    get_team_summary(team.id),
    list_team_members(team.id),
  ]);
  const periods = periods_result.ok ? periods_result.data : [];
  const query = parse_team_query(params, periods);
  const products = await list_team_products(team.slug, query, periods);

  return (
    <div className={layout.stack_loose}>
      <TeamHeader team={team} images={images} periods={periods} actions={actions} />
      {summary.ok ? (
        <TeamSummary product_count={team.product_count} summary={summary.data} />
      ) : (
        <ErrorMessage message="Ürün özeti şu an yüklenemiyor." />
      )}
      {products.ok ? (
        <TeamProducts slug={team.slug} query={query} periods={periods} page={products.data} />
      ) : (
        <ErrorMessage message="Ekibin ürünleri şu an yüklenemiyor." />
      )}
      {periods_result.ok ? (
        <TeamTimeline periods={periods} product_count={team.product_count} />
      ) : (
        <ErrorMessage message="Ekibin dönemleri şu an yüklenemiyor." />
      )}
      {members.ok ? (
        <TeamMembers list={members.data} />
      ) : (
        <ErrorMessage message="Ekip üyeleri şu an yüklenemiyor." />
      )}
    </div>
  );
}
