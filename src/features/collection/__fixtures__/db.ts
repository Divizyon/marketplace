/**
 * Testler için kayıt tutan sahte Supabase istemcisi. Her sorgu `calls`'a tablo, işlem, gönderilen
 * değer ve filtrelerle yazılır. Yanıtlar `reply("tablo.işlem", …)` ile sıraya konur; son yanıt
 * tekrar kullanılır, yanıt verilmemişse boş liste döner.
 */
type Reply = { data?: unknown; error?: { code?: string; message?: string } | null };
export type FakeCall = {
  target: string;
  payload?: unknown;
  filters: [string, ...unknown[]][];
};

export function fake_db() {
  const calls: FakeCall[] = [];
  const replies = new Map<string, Reply[]>();

  function answer(target: string, single: boolean) {
    const queue = replies.get(target) ?? [];
    const reply = (queue.length > 1 ? queue.shift() : queue[0]) ?? { data: [] };
    const data = reply.data ?? null;
    return {
      data: single && Array.isArray(data) ? (data[0] ?? null) : data,
      error: reply.error ?? null,
    };
  }

  function builder(call: FakeCall) {
    let single = false;
    const chain: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => {
        calls.push(call);
        return Promise.resolve(answer(call.target, single)).then(resolve, reject);
      },
    };
    for (const name of ["eq", "in", "is", "contains", "limit", "or", "order", "range", "select"]) {
      chain[name] = (...args: unknown[]) => {
        if (name !== "select") call.filters.push([name, ...args]);
        return chain;
      };
    }
    for (const name of ["single", "maybeSingle"]) {
      chain[name] = () => {
        single = true;
        return chain;
      };
    }
    return chain;
  }

  const from = (table: string) => {
    const start = (op: string) => (payload?: unknown) =>
      builder({ target: `${table}.${op}`, payload, filters: [] });
    return {
      select: start("select"),
      insert: start("insert"),
      update: start("update"),
      delete: start("delete"),
    };
  };
  const rpc = (name: string, payload: unknown) =>
    builder({ target: `rpc.${name}`, payload, filters: [] });

  return {
    client: { schema: () => ({ from, rpc }) },
    calls,
    calls_to: (target: string) => calls.filter((call) => call.target === target),
    reply: (target: string, ...queue: Reply[]) => void replies.set(target, queue),
    reset: () => {
      calls.length = 0;
      replies.clear();
    },
  };
}
