import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  deleteHiddenProduct,
  insertHiddenProduct,
  insertProfileSettings,
  updateProfileSettings,
} from "./rpc";

type Call = { schema: string; table: string; method: string; args: unknown[] };

/**
 * Supabase istemcisi taklidi: hangi şemada hangi tabloya hangi işlemin gittiğini kaydeder. Zincirdeki
 * her çağrı aynı kurucuyu döner; `await` edilince boş başarılı sonuç verir.
 */
function fakeClient() {
  const calls: Call[] = [];
  const client = {
    schema(schema: string) {
      return {
        from(table: string) {
          const builder: Record<string, unknown> = {};
          for (const method of ["select", "insert", "update", "delete", "eq", "maybeSingle"]) {
            builder[method] = (...args: unknown[]) => {
              calls.push({ schema, table, method, args });
              return builder;
            };
          }
          builder.then = (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
          return builder;
        },
      };
    },
  };
  return { calls, client: client as never };
}

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PRODUCT_ID = "00000000-0000-4000-8000-0000000000a1";

describe("rpc yazma işlemleri (T-110 · AC-7.2.2-03)", () => {
  it("'adım görünmesin' işaretlemek yalnız profile_hidden_products'a satır ekler", async () => {
    const { calls, client } = fakeClient();

    await insertHiddenProduct(client, USER_ID, PRODUCT_ID);

    expect(calls).toEqual([
      {
        schema: "marketplace",
        table: "profile_hidden_products",
        method: "insert",
        args: [{ user_id: USER_ID, product_id: PRODUCT_ID }],
      },
    ]);
  });

  it("işareti kaldırmak yalnız kullanıcının o ürün satırını siler", async () => {
    const { calls, client } = fakeClient();

    await deleteHiddenProduct(client, USER_ID, PRODUCT_ID);

    expect(calls.map((c) => c.table)).toEqual([
      "profile_hidden_products",
      "profile_hidden_products",
      "profile_hidden_products",
    ]);
    expect(calls.map((c) => [c.method, ...c.args])).toEqual([
      ["delete"],
      ["eq", "user_id", USER_ID],
      ["eq", "product_id", PRODUCT_ID],
    ]);
  });

  it("bölüm ayarı yalnız profiles'ta verilen kolonu günceller", async () => {
    const { calls, client } = fakeClient();

    await updateProfileSettings(client, USER_ID, { show_badges: false });

    expect(new Set(calls.map((c) => c.table))).toEqual(new Set(["profiles"]));
    expect(calls.find((c) => c.method === "update")?.args).toEqual([{ show_badges: false }]);
    expect(calls.find((c) => c.method === "eq")?.args).toEqual(["user_id", USER_ID]);
  });

  it("profil satırı oturum kullanıcısı ve verilen kolonla eklenir", async () => {
    const { calls, client } = fakeClient();

    await insertProfileSettings(client, USER_ID, { show_photo: false });

    expect(calls).toEqual([
      {
        schema: "marketplace",
        table: "profiles",
        method: "insert",
        args: [{ user_id: USER_ID, show_photo: false }],
      },
    ]);
  });

  it("hiçbir yazma işlemi product_members'a gitmez", async () => {
    const { calls, client } = fakeClient();

    await insertHiddenProduct(client, USER_ID, PRODUCT_ID);
    await deleteHiddenProduct(client, USER_ID, PRODUCT_ID);
    await updateProfileSettings(client, USER_ID, { is_public: true });
    await insertProfileSettings(client, USER_ID, { show_timeline: false });

    expect(calls.some((c) => c.table === "product_members")).toBe(false);
  });
});
