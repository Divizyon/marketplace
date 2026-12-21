"use server";

import { revalidatePath } from "next/cache";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expireShowcaseCollections } from "@/shared/cache/tags";
import { fail, type Result } from "@/shared/result";
import { COLLECTION_PATH, COLLECTIONS_PATH } from "./paths";
import {
  get_collection,
  list_collection_marks,
  list_smart_contents,
  type CollectionMark,
} from "./queries";
import { is_uuid } from "./schemas";
import { read_rule_preview } from "./smart-queries";
import {
  free_pin_position,
  NOT_SMART_ERROR,
  parse_rule,
  PIN_LIMIT_ERROR,
  PRODUCT_NOT_VISIBLE,
  RULE_INVALID_ERROR,
  RULE_SAVE_FAILED,
  RULE_STALE_ERROR,
  type RulePreview,
  type RuleValues,
  type SmartResult,
  type SmartRule,
} from "./smart-rules";
import {
  COLLECTION_INVALID_FORM,
  COLLECTION_NO_ACCESS,
  COLLECTION_PRODUCT_FAILED,
  COLLECTION_PRODUCTS_CHANGED,
  COLLECTION_STALE_ERROR,
} from "./types";

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

async function marketplace() {
  return (await createClient()).schema("marketplace");
}

function error_message(
  scope: string,
  error: { code?: string; message?: string },
  fallback: string,
): string {
  if (error.code === "42501") return COLLECTION_NO_ACCESS;
  console.error(`[collection] ${scope}:`, error.code, error.message);
  return fallback;
}

/** Yetki → kimlik → koleksiyon var mı ve Akıllı mı. Sorun varsa hata metni, yoksa `null`. */
async function refuse(collection_id: unknown): Promise<string | null> {
  if (!(await isProgramTeam())) return PROGRAM_TEAM_REQUIRED;
  if (!is_uuid(collection_id)) return COLLECTION_INVALID_FORM;
  const collection = await get_collection(collection_id);
  if (!collection.ok) return collection.error;
  if (!collection.data) return COLLECTION_STALE_ERROR;
  return collection.data.kind === "smart" ? null : NOT_SMART_ERROR;
}

/** Güncel içerikle döner; hatada da ekran kayıtlı hâli gösterir. */
async function finish(collection_id: string, error: string | null): Promise<SmartResult> {
  revalidatePath(COLLECTIONS_PATH);
  revalidatePath(COLLECTION_PATH(collection_id));
  expireShowcaseCollections({ id: collection_id });
  const contents = await list_smart_contents(collection_id);
  if (error !== null) {
    return { ok: false, error, contents: contents.ok ? contents.data : undefined };
  }
  return contents.ok ? { ok: true, contents: contents.data } : contents;
}

/** Kaydetmeden önce eşleşen ürün sayısı ve ilk ürünler; hiçbir şey yazmaz. */
export async function preview_rule(values: RuleValues): Promise<Result<RulePreview>> {
  if (!(await isProgramTeam())) return fail(PROGRAM_TEAM_REQUIRED);
  const parsed = parse_rule(values);
  return parsed.ok ? read_rule_preview(parsed.rule) : fail(parsed.error);
}

/**
 * Kuralı kaydeder. `previous`, ekranın bildiği kayıtlı kuraldır (`null`: henüz yok); kayıt ona
 * koşulludur. Tabloda sürüm kolonu olmadığı için koşul bütün alanların eski değeridir: araya başka
 * kayıt girdiyse üstüne yazılmaz.
 */
export async function save_rule(
  collection_id: string,
  values: RuleValues,
  previous: RuleValues | null,
): Promise<SmartResult> {
  const refused = await refuse(collection_id);
  if (refused) return { ok: false, error: refused };
  const next = parse_rule(values);
  if (!next.ok) return { ok: false, error: next.error };

  let error: { code?: string; message?: string } | null;
  let written = true;
  if (previous === null) {
    ({ error } = await (
      await marketplace()
    )
      .from("collection_rules")
      .insert({ collection_id, ...next.rule }));
    if (error?.code === UNIQUE_VIOLATION)
      return { ok: false, stale: true, error: RULE_STALE_ERROR };
  } else {
    const known = parse_rule(previous);
    if (!known.ok) return { ok: false, error: COLLECTION_INVALID_FORM };
    let query = (await marketplace())
      .from("collection_rules")
      .update(next.rule)
      .eq("collection_id", collection_id);
    for (const column of Object.keys(known.rule) as (keyof SmartRule)[]) {
      const value = known.rule[column];
      query = value === null ? query.is(column, null) : query.eq(column, value);
    }
    const result = await query.select("collection_id");
    error = result.error;
    written = (result.data ?? []).length > 0;
  }
  if (error?.code === FOREIGN_KEY_VIOLATION) return { ok: false, error: RULE_INVALID_ERROR };
  if (error) {
    return { ok: false, error: error_message("collection_rules", error, RULE_SAVE_FAILED) };
  }
  if (!written) return { ok: false, stale: true, error: RULE_STALE_ERROR };
  return finish(collection_id, null);
}

type MarkChange = {
  is_pinned: boolean;
  is_excluded: boolean;
  position: number | null;
};

/** Satır varsa günceller (küratör notu korunur), yoksa ekler. `upsert` kolon izinlerine takılır. */
async function write_mark(
  collection_id: string,
  product_id: string,
  exists: boolean,
  change: MarkChange,
): Promise<string | null> {
  const table = (await marketplace()).from("collection_products");
  const { data, error } = exists
    ? await table
        .update(change)
        .eq("collection_id", collection_id)
        .eq("product_id", product_id)
        .select("product_id")
    : await table.insert({ collection_id, product_id, ...change }).select("product_id");
  if (error?.code === UNIQUE_VIOLATION) return COLLECTION_PRODUCTS_CHANGED;
  if (error) return error_message("collection_products", error, COLLECTION_PRODUCT_FAILED);
  return data.length > 0 ? null : COLLECTION_PRODUCTS_CHANGED;
}

async function change_mark(
  collection_id: string,
  product_id: string,
  change: (
    mark: CollectionMark | undefined,
    marks: readonly CollectionMark[],
  ) => Promise<string | null>,
): Promise<SmartResult> {
  const refused = await refuse(collection_id);
  if (refused) return { ok: false, error: refused };
  if (!is_uuid(product_id)) return { ok: false, error: COLLECTION_INVALID_FORM };
  const marks = await list_collection_marks(collection_id);
  if (!marks.ok) return marks;
  const mark = marks.data.find((row) => row.product_id === product_id);
  return finish(collection_id, await change(mark, marks.data));
}

/** Ürünü başa sabitler; kurala uymasa da koleksiyona girer. Hariç tutulduysa işareti kalkar. */
export async function pin_product(collection_id: string, product_id: string): Promise<SmartResult> {
  return change_mark(collection_id, product_id, async (mark, marks) => {
    if (mark?.is_pinned) return null;
    const position = free_pin_position(
      marks.filter((row) => row.is_pinned).map((row) => row.position),
    );
    if (position === null) return PIN_LIMIT_ERROR;
    const visible = await (
      await marketplace()
    )
      .from("public_products")
      .select("id")
      .eq("id", product_id)
      .maybeSingle();
    if (visible.error) {
      return error_message("public_products", visible.error, COLLECTION_PRODUCT_FAILED);
    }
    if (!visible.data) return PRODUCT_NOT_VISIBLE;
    return write_mark(collection_id, product_id, mark !== undefined, {
      is_pinned: true,
      is_excluded: false,
      position,
    });
  });
}

/** Sabiti kaldırır; ürün kurala uyuyorsa kural sırasında kalır. */
export async function unpin_product(
  collection_id: string,
  product_id: string,
): Promise<SmartResult> {
  return change_mark(collection_id, product_id, async (mark) =>
    mark?.is_pinned
      ? write_mark(collection_id, product_id, true, {
          is_pinned: false,
          is_excluded: false,
          position: null,
        })
      : null,
  );
}

/** Kurala uysa da koleksiyona girmez; sabitse sabiti kalkar, notunu veritabanı siler. */
export async function exclude_product(
  collection_id: string,
  product_id: string,
): Promise<SmartResult> {
  return change_mark(collection_id, product_id, async (mark) =>
    mark?.is_excluded
      ? null
      : write_mark(collection_id, product_id, mark !== undefined, {
          is_pinned: false,
          is_excluded: true,
          position: null,
        }),
  );
}

/** Hariç işaretini kaldırır; ürün kurala uyuyorsa geri gelir. */
export async function include_product(
  collection_id: string,
  product_id: string,
): Promise<SmartResult> {
  return change_mark(collection_id, product_id, async (mark) =>
    mark?.is_excluded
      ? write_mark(collection_id, product_id, true, {
          is_pinned: false,
          is_excluded: false,
          position: null,
        })
      : null,
  );
}
