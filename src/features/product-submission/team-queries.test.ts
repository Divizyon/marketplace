import { beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu modülleri taklit edilir; veritabanına gidilmez, veriler sentetiktir.
vi.mock("server-only", () => ({}));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const OWNER = "00000000-0000-4000-8000-00000000000a";
const MEMBER = "00000000-0000-4000-8000-00000000000b";
const CANDIDATE = "00000000-0000-4000-8000-00000000000c";

type Response = { data: unknown; error: { message: string } | null };

/** "şema.tablo" ya da "rpc:ad" anahtarına göre yanıt. */
let responses: Record<string, Response>;
const usersIn = vi.fn();

function query(key: string) {
  const q = {
    select: () => q,
    eq: () => q,
    order: () => Promise.resolve(responses[key]),
    maybeSingle: () => Promise.resolve(responses[key]),
    in: (column: string, values: string[]) => {
      usersIn(column, values);
      return Promise.resolve(responses[key]);
    },
  };
  return q;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: (schema: string) => ({
      from: (table: string) => query(`${schema}.${table}`),
      rpc: (name: string) => Promise.resolve(responses[`rpc:${name}`]),
    }),
  }),
}));

const { getProductTeam } = await import("./team-queries");

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  responses = {
    "marketplace.products": { data: { id: PRODUCT_ID, name: "Seed Ürün" }, error: null },
    "marketplace.product_members": {
      data: [
        { user_id: OWNER, project_role: "role_a", is_owner: true, created_at: "2026-12-01" },
        { user_id: MEMBER, project_role: "role_a", is_owner: false, created_at: "2026-12-02" },
      ],
      error: null,
    },
    "marketplace.project_roles": { data: [{ code: "role_a", label: "Rol A" }], error: null },
    // Aktif katılımcı listesinde ekip üyeleri YOK; yalnızca eklenebilecek bir kişi var.
    "rpc:list_active_participants": {
      data: [{ id: CANDIDATE, name: "Deniz", surname: "Kaya" }],
      error: null,
    },
    "ortak.users": {
      data: [
        { id: OWNER, name: "Ayşe", surname: "Yılmaz" },
        { id: MEMBER, name: "Can", surname: "Demir" },
      ],
      error: null,
    },
  };
});

async function loadTeam() {
  const result = await getProductTeam(PRODUCT_ID, OWNER);
  if (!result.ok || result.data.kind !== "found") throw new Error("ekip yüklenemedi");
  return result.data.team;
}

describe("getProductTeam · üye adları (QA TS-F1.3-001)", () => {
  it("aktif katılımcı listesinde olmayan üyeler, Ürün Sahibi dahil, adıyla görünür", async () => {
    const team = await loadTeam();
    expect(usersIn).toHaveBeenCalledWith("id", [OWNER, MEMBER]);
    expect(team.members.map((m) => [m.name, m.is_owner])).toEqual([
      ["Ayşe Yılmaz", true],
      ["Can Demir", false],
    ]);
  });

  it("eklenebilecek kişiler yine aktif katılımcı listesinden gelir", async () => {
    const team = await loadTeam();
    expect(team.candidates).toEqual([{ value: CANDIDATE, label: "Deniz Kaya" }]);
  });

  it("ortak.users okunamazsa aktif katılımcının adı korunur", async () => {
    responses["rpc:list_active_participants"] = {
      data: [{ id: OWNER, name: "Ayşe", surname: "Yılmaz" }],
      error: null,
    };
    responses["ortak.users"] = { data: null, error: { message: "permission denied" } };
    const team = await loadTeam();
    expect(team.members.map((m) => m.name)).toEqual(["Ayşe Yılmaz", null]);
    expect(team.candidates).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  });

  it.each([{ shared_rows: [] }, { shared_rows: [{ id: OWNER, name: " ", surname: "Yılmaz" }] }])(
    "ortak.users içinde üyenin adı yoksa katılımcı listesindeki adı kullanır (%j)",
    async ({ shared_rows }) => {
      responses["rpc:list_active_participants"] = {
        data: [
          { id: OWNER, name: "Ayşe", surname: "Yılmaz" },
          { id: MEMBER, name: "Eski", surname: "Ad" },
        ],
        error: null,
      };
      responses["ortak.users"] = {
        data: [...shared_rows, { id: MEMBER, name: "Can", surname: "Demir" }],
        error: null,
      };
      const team = await loadTeam();
      expect(team.members.map((m) => m.name)).toEqual(["Ayşe Yılmaz", "Can Demir"]);
    },
  );
});
