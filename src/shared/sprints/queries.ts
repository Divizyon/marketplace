import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import {
  istanbulToday,
  SPRINT_LIST_ERROR,
  type SprintOption,
  type SprintRow,
  withSprintLabels,
} from "./types";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

const SPRINT_COLUMNS = "id, name, starts_on, ends_on, iterations(name)" as const;

/**
 * Başlamış sprintler (bkz. `types.ts`): `starts_on <= bugün` (Europe/Istanbul), `starts_on` azalan,
 * eşit başlangıçta `id` azalan. Kullanıcının oturumuyla okunur ("sprints: oturum açan okur",
 * "iterations: oturum açan okur"). Hata loglanır, `fail` döner; çağıran ekranı kırmaz.
 */
export async function listStartedSprints(
  supabase: ServerSupabase,
  now: Date = new Date(),
): Promise<Result<SprintOption[]>> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("sprints")
    .select(SPRINT_COLUMNS)
    .lte("starts_on", istanbulToday(now))
    .order("starts_on", { ascending: false })
    .order("id", { ascending: false });

  if (error) {
    console.error("[sprints] listStartedSprints:", error.message);
    return fail(SPRINT_LIST_ERROR);
  }

  const rows: SprintRow[] = data.map((sprint) => ({
    id: sprint.id,
    name: sprint.name,
    iteration_name: sprint.iterations?.name ?? null,
    starts_on: sprint.starts_on,
    ends_on: sprint.ends_on,
  }));
  return ok(withSprintLabels(rows));
}
