import { describe, expect, it } from "vitest";
import { is_exposed, to_api_maturity_history, to_api_product } from "./mapper";
import { MATURITY_LEVELS, to_maturity, to_maturity_id } from "./maturity";
import type { ProductSourceRow } from "./types";

const ORIGIN = "https://marketplace.example";

const ROW: ProductSourceRow = {
  id: "7c1e2b40-9a3d-4f1e-8b2c-1d5e6f7a8b90",
  name: "Stilağı",
  summary: "Kombin öneren uygulama",
  category: "mobile",
  platform: "web",
  source: "sprint_case",
  slug: "stilagi",
  status: "published",
  updated_at: "2026-12-10T14:02:11.123456+00:00",
  published_at: "2026-12-10T09:00:00+00:00",
  first_published_log_at: "2026-12-08T09:30:00+00:00",
  last_unpublished_log_at: null,
  is_past_period: false,
  maturity: "beta",
  sprint_id: 7,
  sprint_name: "Sprint 7",
};

const CONTRACT_FIELDS = [
  "id",
  "name",
  "summary",
  "category",
  "platforms",
  "source",
  "url",
  "status",
  "is_active",
  "first_published_at",
  "updated_at",
  "unpublished_at",
  "is_past_period",
  "period",
  "maturity",
  "team",
  "sprint",
].sort();

describe("to_api_product", () => {
  it("AC-5.1.1-01: sözleşmedeki 17 alanı, boş alanları null bırakarak döndürür", () => {
    const product = to_api_product({ ...ROW, maturity: null, sprint_id: null }, ORIGIN);
    expect(Object.keys(product).sort()).toEqual(CONTRACT_FIELDS);
    expect(product).toMatchObject({
      id: ROW.id,
      platforms: ["web"],
      url: `${ORIGIN}/showcase/stilagi`,
      status: "published",
      is_active: true,
      period: null,
      maturity: null,
      team: null,
      sprint: null,
      unpublished_at: null,
    });
  });

  it("AC-5.1.1-01: tarih-saatleri ISO 8601 UTC ve Z ekiyle verir", () => {
    const product = to_api_product(ROW, ORIGIN);
    expect(product.updated_at).toBe("2026-12-10T14:02:11.123Z");
    expect(product.first_published_at).toBe("2026-12-08T09:30:00.000Z");
  });

  it("AC-5.1.1-01: first_published_at ilk yayın kaydından gelir, yeniden yayında değişmez (AC-2.3.1-05)", () => {
    expect(to_api_product(ROW, ORIGIN).first_published_at).toBe("2026-12-08T09:30:00.000Z");
    // İlk yayın kaydı yoksa published_at'e düşer.
    expect(
      to_api_product({ ...ROW, first_published_log_at: null }, ORIGIN).first_published_at,
    ).toBe("2026-12-10T09:00:00.000Z");
  });

  it("AC-5.1.3-02: kaldırılan ürün unpublished, is_active false ve unpublished_at ile döner", () => {
    const product = to_api_product(
      { ...ROW, status: "unpublished", last_unpublished_log_at: "2026-12-11T08:00:00+00:00" },
      ORIGIN,
    );
    expect(product).toMatchObject({
      status: "unpublished",
      is_active: false,
      unpublished_at: "2026-12-11T08:00:00.000Z",
    });
  });

  it("AC-5.1.3-02: yeniden yayımlanan üründe eski kaldırma zamanı gönderilmez", () => {
    const product = to_api_product(
      { ...ROW, last_unpublished_log_at: "2026-12-09T08:00:00+00:00" },
      ORIGIN,
    );
    expect(product.unpublished_at).toBeNull();
    expect(product.is_active).toBe(true);
  });

  it("AC-5.1.1-01: arşivlenen ürün archived ve is_active true döner", () => {
    expect(to_api_product({ ...ROW, status: "archived" }, ORIGIN)).toMatchObject({
      status: "archived",
      is_active: true,
    });
  });

  it("AC-5.1.4-04: gerekçe, destek e-postası ve üye bilgisi satırda olsa da yanıta geçmez", () => {
    const leaky = {
      ...ROW,
      rejection_reason: "gizli gerekçe",
      unpublish_reason: "gizli kaldırma",
      support_email: "destek@example.com",
      member_user_ids: ["00000000-0000-4000-8000-000000000001"],
      changed_by: "00000000-0000-4000-8000-000000000002",
      review_note: "inceleme notu",
    } as ProductSourceRow;
    const json = JSON.stringify(to_api_product(leaky, ORIGIN));
    for (const secret of [
      "gizli",
      "destek@",
      "member",
      "changed_by",
      "inceleme notu",
      "00000000-0000-4000-8000-00000000000",
    ]) {
      expect(json).not.toContain(secret);
    }
  });
});

describe("is_exposed", () => {
  it("AC-5.1.1-02: taslak ve incelemedeki ürünler gönderilmez", () => {
    expect(is_exposed({ ...ROW, status: "draft" })).toBe(false);
    expect(is_exposed({ ...ROW, status: "pending_review" })).toBe(false);
    expect(is_exposed(ROW)).toBe(true);
    expect(is_exposed({ ...ROW, status: "archived" })).toBe(true);
    expect(is_exposed({ ...ROW, status: "unpublished" })).toBe(true);
  });

  it("AC-5.1.1-02: hiç yayımlanmamış ürün gönderilmez", () => {
    expect(
      is_exposed({
        ...ROW,
        status: "unpublished",
        first_published_log_at: null,
        published_at: null,
      }),
    ).toBe(false);
  });
});

describe("olgunluk", () => {
  it("AC-5.1.2-01: maturity {id, name} biçimindedir, DB discontinued → stopped", () => {
    expect(to_maturity("beta")).toEqual({ id: "beta", name: "Beta" });
    expect(to_maturity("live")).toEqual({ id: "live", name: "Yayında" });
    expect(to_maturity("discontinued")).toEqual({ id: "stopped", name: "Durduruldu" });
  });

  it("AC-5.1.2-01: boş ya da bilinmeyen kod null olur", () => {
    for (const code of ["", "constructor", "toString", "unknown"]) {
      expect(to_maturity_id(code), code).toBeNull();
    }
  });

  it("AC-5.1.2-01: seviyesi olmayan ürün maturity null ile döner, listeden çıkmaz", () => {
    const row = { ...ROW, maturity: null };
    expect(is_exposed(row)).toBe(true);
    expect(to_api_product(row, ORIGIN).maturity).toBeNull();
  });

  it("AC-5.1.2-02: ölçek sözleşmedeki dört kimliği sırayla içerir", () => {
    expect(MATURITY_LEVELS.map((l) => l.id)).toEqual(["demo", "beta", "live", "stopped"]);
  });

  it("AC-5.1.2-03: geçmiş eskiden yeniye, is_estimated ile ve değiştiren kişi olmadan döner", () => {
    const history = to_api_maturity_history([
      {
        previous_maturity: "beta",
        new_maturity: "discontinued",
        changed_at: "2026-12-10T16:20:00+00:00",
        is_baseline: false,
      },
      {
        previous_maturity: null,
        new_maturity: "demo",
        changed_at: "2026-12-01T10:00:00+00:00",
        is_baseline: true,
        changed_by: "00000000-0000-4000-8000-000000000002",
      } as never,
    ]);
    expect(history).toEqual([
      { from: null, to: "demo", changed_at: "2026-12-01T10:00:00.000Z", is_estimated: true },
      {
        from: "beta",
        to: "stopped",
        changed_at: "2026-12-10T16:20:00.000Z",
        is_estimated: false,
      },
    ]);
    expect(JSON.stringify(history)).not.toContain("changed_by");
  });
});

describe("ekip ve sprint (T-084)", () => {
  it("AC-5.2.2-01: ekip kolonları yokken team null, ürün listeden çıkmaz", () => {
    expect(is_exposed(ROW)).toBe(true);
    expect(to_api_product(ROW, ORIGIN).team).toBeNull();
  });

  it("AC-5.2.2-01: sprint atanmamış üründe sprint null", () => {
    expect(
      to_api_product({ ...ROW, sprint_id: null, sprint_name: null }, ORIGIN).sprint,
    ).toBeNull();
  });

  it("AC-5.2.2-02: sprint kimliği string, dönem null", () => {
    expect(to_api_product(ROW, ORIGIN).sprint).toEqual({ id: "7", name: "Sprint 7", period: null });
  });

  it("AC-5.2.2-02: ekip {id, name, is_active}; pasif ekipte is_active false, üye bilgisi yok", () => {
    const active = to_api_product(
      { ...ROW, team_id: "tm_014", team_name: "Kuzey", team_is_active: true },
      ORIGIN,
    );
    expect(active.team).toEqual({ id: "tm_014", name: "Kuzey", is_active: true });
    const passive = to_api_product(
      { ...ROW, team_id: "tm_014", team_name: "Kuzey", team_is_active: false },
      ORIGIN,
    );
    expect(passive.team).toEqual({ id: "tm_014", name: "Kuzey", is_active: false });
  });

  it("AC-5.2.2-02: aynı ekip ve sprint her üründe aynı kimlikle gönderilir", () => {
    const a = to_api_product({ ...ROW, team_id: "tm_014", team_name: "Kuzey" }, ORIGIN);
    const b = to_api_product(
      { ...ROW, id: "00000000-0000-4000-8000-000000000099", team_id: "tm_014", team_name: "Kuzey" },
      ORIGIN,
    );
    expect(a.team?.id).toBe(b.team?.id);
    expect(a.sprint?.id).toBe(b.sprint?.id);
  });
});
