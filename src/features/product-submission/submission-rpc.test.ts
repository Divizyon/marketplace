import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { callSubmitProduct, callWithdrawProductSubmission } = await import("./submission-rpc");

type RpcResult = { data: string | null; error: { code?: string; message: string } | null };

/** Sahte istemci: schema → rpc → (setHeader) → sonuç. Çağrılar kaydedilir. */
function fakeClient(result: RpcResult) {
  const calls: { fn: string; args: unknown; headers: [string, string][] }[] = [];
  const client = {
    schema(name: string) {
      expect(name).toBe("marketplace");
      return {
        rpc(fn: string, args: unknown) {
          const call = { fn, args, headers: [] as [string, string][] };
          calls.push(call);
          const builder = {
            setHeader(header: string, value: string) {
              call.headers.push([header, value]);
              return builder;
            },
            then: (resolve: (r: RpcResult) => unknown) => Promise.resolve(result).then(resolve),
          };
          return builder;
        },
      };
    },
  };
  return { client: client as never, calls };
}

const ARGS = {
  p_product_id: "00000000-0000-4000-8000-000000000001",
  p_updated_at: "2026-12-07T10:00:00.123456+00:00",
};

describe("submission-rpc", () => {
  it("gönderim: kanıt başlığı yalnızca submit_product isteğine eklenir", async () => {
    const { client, calls } = fakeClient({ data: "2026-12-07T10:05:00.1+00:00", error: null });
    expect(await callSubmitProduct(client, ARGS, '{"v":1}')).toEqual({
      ok: true,
      updated_at: "2026-12-07T10:05:00.1+00:00",
    });
    expect(calls).toEqual([
      {
        fn: "submit_product",
        args: ARGS,
        headers: [["x-marketplace-submission-proof", '{"v":1}']],
      },
    ]);
  });

  it("geri çekme başlıksızdır", async () => {
    const { client, calls } = fakeClient({ data: "2026-12-07T10:05:00+00:00", error: null });
    expect((await callWithdrawProductSubmission(client, ARGS)).ok).toBe(true);
    expect(calls).toEqual([{ fn: "withdraw_product_submission", args: ARGS, headers: [] }]);
  });

  it("null çakışmadır; 42501 oturum, 23514 koşul, diğerleri rpc hatası", async () => {
    const run = (result: RpcResult) =>
      callWithdrawProductSubmission(fakeClient(result).client, ARGS);
    expect(await run({ data: null, error: null })).toEqual({ ok: false, kind: "conflict" });
    expect(await run({ data: null, error: { code: "42501", message: "oturum gerekli" } })).toEqual({
      ok: false,
      kind: "unauthenticated",
    });
    expect((await run({ data: null, error: { code: "23514", message: "x" } })).ok).toBe(false);
    expect(await run({ data: null, error: { code: "23514", message: "x" } })).toMatchObject({
      kind: "rejected",
    });
    expect(await run({ data: null, error: { code: "PGRST", message: "x" } })).toMatchObject({
      kind: "rpc",
    });
  });
});
