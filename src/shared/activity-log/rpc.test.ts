import { describe, expect, it, vi } from "vitest";
import type { createClient } from "@/lib/supabase/server";

vi.mock("server-only", () => ({}));

import { getProductActivityLogRpc } from "./rpc";
import type { ProductActivityLogRow } from "./types";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function makeClient(response: { data: ProductActivityLogRow[] | null; error: unknown }) {
  const rpc = vi.fn(async () => response);
  const schema = vi.fn(() => ({ rpc }));
  return { supabase: { schema } as unknown as ServerClient, schema, rpc };
}

describe("getProductActivityLogRpc", () => {
  it("p_product_id, p_limit ve p_before_id parametrelerini marketplace şemasından iletir", async () => {
    const rows: ProductActivityLogRow[] = [
      {
        id: 42,
        revision_id: null,
        action: "published",
        details: null,
        created_at: "2026-12-17T10:00:00Z",
        actor_id: "u-1",
        actor_name: "Pelin Program",
        actor_is_masked: false,
      },
      {
        id: 41,
        revision_id: null,
        action: "archived",
        details: { reason: "Tamamlandı" },
        created_at: "2026-12-17T09:00:00Z",
        actor_id: null,
        actor_name: "Maskeli Aktör",
        actor_is_masked: true,
      },
    ];
    const { supabase, schema, rpc } = makeClient({ data: rows, error: null });

    const result = await getProductActivityLogRpc(supabase, {
      p_product_id: "p-1",
      p_limit: 20,
      p_before_id: 50,
    });

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledWith("get_product_activity_log", {
      p_product_id: "p-1",
      p_limit: 20,
      p_before_id: 50,
    });
    expect(result.error).toBeNull();
    expect(result.data).toEqual(rows);
  });

  it("isteğe bağlı parametreler verilmezse payload'a eklemez", async () => {
    const { supabase, rpc } = makeClient({ data: [], error: null });

    await getProductActivityLogRpc(supabase, { p_product_id: "p-2" });

    expect(rpc).toHaveBeenCalledWith("get_product_activity_log", { p_product_id: "p-2" });
  });

  it("yetkisiz (42501) hatasını olduğu gibi iletir", async () => {
    const error = { code: "42501", message: "ürün işlem geçmişine erişim yok" };
    const { supabase } = makeClient({ data: null, error });

    const result = await getProductActivityLogRpc(supabase, { p_product_id: "p-3" });

    expect(result.data).toBeNull();
    expect(result.error).toEqual(error);
  });
});
