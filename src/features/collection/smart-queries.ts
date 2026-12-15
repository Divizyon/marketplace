import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { find_rule_matches, list_source_options, to_products } from "./queries";
import {
  RULE_PREVIEW_LIMIT,
  type RuleOptions,
  type RulePreview,
  type SmartRule,
} from "./smart-rules";
import { COLLECTION_LOAD_FAILED } from "./types";

/** Kural formunun okumaları (T-126). Koleksiyonun ürünleri `queries.ts` · `list_smart_contents`. */

const DICTIONARIES = {
  category: "categories",
  platform: "platforms",
  maturity: "maturity_levels",
  technology: "technologies",
  source: "sources",
} as const;
type DictionaryKey = keyof typeof DICTIONARIES;

/** Filtre seçenekleri: sözlükler sözlük sırasıyla, sprint ve dönem koleksiyon formundakiyle aynı. */
export async function list_rule_options(): Promise<Result<RuleOptions>> {
  await requireProgramTeam();
  const db = (await createClient()).schema("marketplace");
  const read = (key: DictionaryKey) =>
    db.from(DICTIONARIES[key]).select("code, label").order("position");
  const [category, platform, maturity, technology, source, periodic] = await Promise.all([
    read("category"),
    read("platform"),
    read("maturity"),
    read("technology"),
    read("source"),
    list_source_options(),
  ]);
  const failed = [category, platform, maturity, technology, source].find((r) => r.error);
  if (failed?.error) {
    console.error("[collection] rule options:", failed.error.code, failed.error.message);
    return fail(COLLECTION_LOAD_FAILED);
  }
  if (!periodic.ok) return periodic;
  const options = ({ data }: typeof category) =>
    (data ?? []).map(({ code, label }) => ({ value: code, label }));
  return ok({
    category: options(category),
    platform: options(platform),
    maturity: options(maturity),
    technology: options(technology),
    source: options(source),
    sprint_id: periodic.data.sprints,
    period_id: periodic.data.periods,
  });
}

/** Kaydetmeden önce kurala uyan ürün sayısı ve ilk ürünler. */
export async function read_rule_preview(rule: SmartRule): Promise<Result<RulePreview>> {
  await requireProgramTeam();
  const supabase = await createClient();
  const matches = await find_rule_matches(supabase, rule);
  if (!matches.ok) return matches;
  return ok({
    total: matches.data.length,
    items: await to_products(supabase, matches.data.slice(0, RULE_PREVIEW_LIMIT)),
  });
}
