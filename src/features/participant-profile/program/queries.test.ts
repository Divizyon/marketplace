// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const ME = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";

type Call = { table: string; steps: [string, ...unknown[]][] };
const { state, requireProgramTeam } = vi.hoisted(() => ({
  state: { respond: (() => ({})) as (call: unknown) => object },
  requireProgramTeam: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam }));
vi.mock("@/shared/participant-profile/avatar-urls", () => ({
  signAvatarKeys: async () => new Map(),
}));
vi.mock("@/shared/units/server", () => ({
  listUnitCategories: async () => ({ ok: true, data: [] }),
}));
vi.mock("../rpc", () => ({ readProfileSettings: async () => ({ data: null, error: null }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({ from: (table: string) => chain({ table, steps: [] }) }),
  }),
}));

/** Her zincir adımını kaydeder; beklenince `state.respond` yanıtını verir. */
function chain(call: Call): unknown {
  return new Proxy(
    {},
    {
      get: (_, step: string) =>
        step === "then"
          ? (done: (value: object) => void) =>
              done({ data: [], error: null, count: 0, ...state.respond(call) })
          : (...args: unknown[]) => chain({ ...call, steps: [...call.steps, [step, ...args]] }),
    },
  );
}

import { getProgramProfile, PROGRAM_PROFILE_ERROR } from "./queries";

const has = (call: Call, ...step: unknown[]) =>
  call.steps.some((s) => JSON.stringify(s) === JSON.stringify(step));

const is_members = (call: Call) =>
  call.table === "activity_log" && has(call, "neq", "actor_id", ME);

beforeEach(() => {
  requireProgramTeam.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getProgramProfile", () => {
  it("kendi kararlarını yayındaki ürünlerden okur, farklı ürünleri sayar, 50 satır listeler", async () => {
    let log_call: Call | undefined;
    state.respond = (raw) => {
      const call = raw as Call;
      if (call.table === "users") return { data: { name: "Ayşe", surname: "Demir" } };
      if (call.table === "activity_log" && !is_members(call)) {
        log_call = call;
        const row = { action: "published", created_at: "2026-12-20T10:00:00Z" };
        const product = { name: "Uzay", category: null, team: null };
        return {
          data: Array.from({ length: 60 }, (_, i) => ({
            ...row,
            id: i,
            product_id: i % 40,
            product,
          })),
        };
      }
      return {};
    };
    const result = await getProgramProfile(ME);
    expect(result).toMatchObject({
      ok: true,
      data: { full_name: "Ayşe Demir", reviewed_product_count: 40, has_more_reviews: true },
    });
    expect(result.ok && result.data.reviews).toHaveLength(50);
    expect(has(log_call!, "eq", "product.status", "published")).toBe(true);
    expect(has(log_call!, "eq", "actor_id", ME)).toBe(true);
    expect(has(log_call!, "is", "details->>past_period", null)).toBe(true);
  });

  it("diğer üyeleri tekilleştirir ve yalnız etkin hesapları okur", async () => {
    let users_call: Call | undefined;
    state.respond = (raw) => {
      const call = raw as Call;
      if (is_members(call)) return { data: [{ actor_id: OTHER }, { actor_id: OTHER }] };
      if (call.table !== "users") return {};
      if (has(call, "eq", "id", ME)) return { data: { name: "Ayşe", surname: "Demir" } };
      users_call = call;
      return { data: [{ id: OTHER, name: "Burak", surname: "Koç" }] };
    };
    const result = await getProgramProfile(ME);
    expect(result.ok && result.data.other_members).toEqual([
      { user_id: OTHER, full_name: "Burak Koç" },
    ]);
    expect(has(users_call!, "in", "id", [OTHER])).toBe(true);
    expect(has(users_call!, "eq", "is_active", true)).toBe(true);
  });

  it("diğer üyeler okunamazsa profil yine açılır", async () => {
    state.respond = (raw) =>
      is_members(raw as Call) ? { data: null, error: { message: "x" } } : {};
    const result = await getProgramProfile(ME);
    expect(result.ok && result.data.other_members).toEqual([]);
  });

  it("seçkiler okunamazsa hata döner", async () => {
    state.respond = (raw) =>
      (raw as Call).table === "selections" ? { data: null, error: { message: "x" } } : {};
    expect(await getProgramProfile(ME)).toEqual({ ok: false, error: PROGRAM_PROFILE_ERROR });
  });

  it("Program Ekibi değilse veri okunmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("yetki"));
    await expect(getProgramProfile(ME)).rejects.toThrow("yetki");
  });
});
