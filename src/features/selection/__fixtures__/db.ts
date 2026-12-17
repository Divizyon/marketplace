import { vi } from "vitest";

/** Supabase istemcisi taklidi (yalnızca testler). Veri sentetiktir (repo public). */

export type DbResponse = {
  data: unknown;
  error: { code?: string; message: string; hint?: string } | null;
};

export type DbCall = {
  kind: "rpc" | "from";
  name: string;
  args?: Record<string, unknown>;
  select?: string;
  filters: [string, ...unknown[]][];
};

type Chain = PromiseLike<DbResponse> & {
  select(columns: string): Chain;
  eq(column: string, value: unknown): Chain;
  in(column: string, values: unknown[]): Chain;
  order(column: string, options?: { ascending?: boolean }): Chain;
  limit(count: number): Chain;
  maybeSingle(): Promise<DbResponse>;
};

/**
 * `schema("marketplace").rpc(...)` ve `.from(...).select().eq().in().order().limit()` zincirlerini
 * taklit eder.
 * Yanıt ad başına verilir (RPC ya da tablo adı); fonksiyon verilirse çağrıya göre üretilir.
 * `maybeSingle` dizinin ilk satırını döner (satır yoksa `null`).
 */
export function fake_db() {
  const responses = new Map<string, DbResponse | ((call: DbCall) => DbResponse)>();
  const calls: DbCall[] = [];

  function chain(call: DbCall): Chain {
    calls.push(call);
    const resolve = (): DbResponse => {
      const r = responses.get(call.name);
      return typeof r === "function" ? r(call) : (r ?? { data: null, error: null });
    };
    const c: Chain = {
      select(columns) {
        call.select = columns;
        return c;
      },
      eq(column, value) {
        call.filters.push(["eq", column, value]);
        return c;
      },
      in(column, values) {
        call.filters.push(["in", column, values]);
        return c;
      },
      order(column, options) {
        call.filters.push(["order", column, options]);
        return c;
      },
      limit(count) {
        call.filters.push(["limit", count]);
        return c;
      },
      async maybeSingle() {
        const r = resolve();
        return { ...r, data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data };
      },
      then: (fulfilled, rejected) => Promise.resolve(resolve()).then(fulfilled, rejected),
    };
    return c;
  }

  const schema = vi.fn(() => ({
    rpc: (name: string, args: Record<string, unknown>) =>
      chain({ kind: "rpc", name, args, filters: [] }),
    from: (name: string) => chain({ kind: "from", name, filters: [] }),
  }));

  return {
    client: { schema },
    calls,
    set(name: string, response: DbResponse | ((call: DbCall) => DbResponse)) {
      responses.set(name, response);
    },
    rows(name: string, data: unknown) {
      responses.set(name, { data, error: null });
    },
    reset() {
      responses.clear();
      calls.length = 0;
    },
    called: (name: string) => calls.filter((c) => c.name === name),
  };
}
