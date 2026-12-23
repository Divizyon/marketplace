import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { insertProfileSettings, updateProfileSettings } from "./rpc";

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

describe("rpc yazma işlemleri (T-110)", () => {
  it("bölüm ayarı yalnız profiles'ta verilen kolonu günceller", async () => {
    const { calls, client } = fakeClient();

    await updateProfileSettings(client, USER_ID, { show_collaborators: false });

    expect(new Set(calls.map((c) => c.table))).toEqual(new Set(["profiles"]));
    expect(calls.find((c) => c.method === "update")?.args).toEqual([{ show_collaborators: false }]);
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

    await updateProfileSettings(client, USER_ID, { show_collaborators: true });
    await insertProfileSettings(client, USER_ID, { show_timeline: false });

    expect(calls.some((c) => c.table === "product_members")).toBe(false);
  });
});
