import { describe, expect, it } from "vitest";
import { buildProductHistorySummary } from "./history";

describe("buildProductHistorySummary", () => {
  it("ekleyen, son düzenleyen ve en yeni üstte alan bazlı eski → yeni farklarını üretir", () => {
    const actors = new Map([
      ["u-1", "Emine Küçcük"],
      ["u-2", "Yankı Kılıç"],
    ]);

    const summary = buildProductHistorySummary(
      [
        {
          id: 10,
          action: "created",
          actor_id: "u-1",
          details: { past_period: true },
          created_at: "2026-12-10T09:00:00Z",
        },
        {
          id: 25,
          action: "product_updated",
          actor_id: "u-2",
          details: {
            changes: [
              { field: "name", from: "Eski Ad", to: "Yeni Ad" },
              { field: "team_id", from: null, to: "t-1" },
            ],
          },
          created_at: "2026-12-13T12:00:00Z",
        },
      ],
      actors,
    );

    expect(summary.created_by).toEqual({
      actor_id: "u-1",
      actor_name: "Emine Küçcük",
      actor_is_masked: undefined,
      at: "2026-12-10T09:00:00Z",
    });
    expect(summary.last_edited_by).toEqual({
      actor_id: "u-2",
      actor_name: "Yankı Kılıç",
      actor_is_masked: undefined,
      at: "2026-12-13T12:00:00Z",
    });
    expect(summary.entries[0]?.id).toBe(25);
    expect(summary.entries[0]?.changes).toEqual([
      { field: "name", field_label: "Ad", from: "Eski Ad", to: "Yeni Ad" },
      { field: "team_id", field_label: "Ekip", from: "—", to: "t-1" },
    ]);
  });

  it("revizyon kayıtlarında ham anahtar yerine Türkçe etiket ve alan adları üretir (T-088 QA)", () => {
    const summary = buildProductHistorySummary([
      {
        id: 40,
        action: "revision_submitted",
        actor_id: "u-1",
        actor_name: "Ayşe Test",
        actor_is_masked: false,
        details: { changed_fields: ["summary", "technologies"] },
        created_at: "2026-12-15T10:00:00Z",
      },
      {
        id: 41,
        action: "revision_rejected",
        actor_id: "u-2",
        actor_name: "Pelin Program",
        actor_is_masked: false,
        details: { reason: "Özet çok kısa.", rejected_fields: ["summary"] },
        created_at: "2026-12-15T11:00:00Z",
      },
    ]);

    expect(summary.entries[0]?.action_label).toBe("Güncelleme geri çevrildi");
    expect(summary.entries[0]?.reason).toBe("Özet çok kısa.");
    expect(summary.entries[0]?.notes).toEqual(["İşaretli alanlar: Özet"]);
    expect(summary.entries[1]?.action_label).toBe("Güncelleme incelemeye gönderildi");
    expect(summary.entries[1]?.notes).toEqual(["Değişen alanlar: Özet, Teknolojiler"]);
  });

  it("hesapsız üye rol değişikliğini ham JSON yerine Türkçe alan değişikliği olarak gösterir (T-090 QA)", () => {
    const roles = new Map([
      ["frontend", "Frontend"],
      ["backend", "Backend"],
    ]);

    const summary = buildProductHistorySummary(
      [
        {
          id: 50,
          action: "guest_member_updated",
          actor_id: "u-2",
          actor_name: "Pelin Program",
          actor_is_masked: false,
          details: {
            guest_id: "g-1",
            from: { full_name: "Deniz Kaya", project_role: "frontend" },
            to: { full_name: "Deniz Kaya", project_role: "backend" },
          },
          created_at: "2026-12-16T09:00:00Z",
        },
      ],
      new Map(),
      { project_roles: roles },
    );

    expect(summary.entries[0]?.notes).toEqual(["Üye: Deniz Kaya"]);
    expect(summary.entries[0]?.changes).toEqual([
      {
        field: "project_role",
        field_label: "Proje rolü",
        from: "Frontend",
        to: "Backend",
      },
    ]);
  });

  it("hesapsız üye ad görünürlüğü kaydında hangi üyenin adının açıldığını yazar (T-090 QA)", () => {
    const summary = buildProductHistorySummary(
      [
        {
          id: 60,
          action: "guest_member_visibility_changed",
          actor_id: "u-2",
          actor_name: "Pelin Program",
          actor_is_masked: false,
          details: {
            guest_id: "g-1",
            from: false,
            to: true,
          },
          created_at: "2026-12-16T10:00:00Z",
        },
      ],
      new Map(),
      { guests: new Map([["g-1", "Deniz Kaya"]]) },
    );

    expect(summary.entries[0]?.action_label).toBe("Hesapsız üye ad görünürlüğü değişti");
    expect(summary.entries[0]?.notes).toEqual(["Üye: Deniz Kaya"]);
    expect(summary.entries[0]?.changes).toEqual([
      {
        field: "show_name_in_showcase",
        field_label: "Vitrinde ad görünürlüğü",
        from: "Gizli",
        to: "Açık",
      },
    ]);
  });

  it("guest_id lookup'ta yoksa aynı geçmişteki önceki guest_member_added kaydından adı çıkarır", () => {
    const summary = buildProductHistorySummary([
      {
        id: 70,
        action: "guest_member_added",
        actor_id: "u-2",
        actor_name: "Pelin Program",
        details: { guest_id: "g-removed", full_name: "Mert Çelik", project_role: "design" },
        created_at: "2026-12-16T08:00:00Z",
      },
      {
        id: 71,
        action: "guest_member_visibility_changed",
        actor_id: "u-2",
        actor_name: "Pelin Program",
        details: { guest_id: "g-removed", from: false, to: true },
        created_at: "2026-12-16T09:00:00Z",
      },
    ]);

    expect(summary.entries[0]?.notes).toEqual(["Üye: Mert Çelik"]);
  });

  it("archived, unpublished ve rejected kayıtlarında gerekçeyi düz metin olarak çıkarır", () => {
    const actors = new Map([["u-1", "Emine Küçcük"]]);
    const summary = buildProductHistorySummary(
      [
        {
          id: 30,
          action: "unpublished",
          actor_id: "u-1",
          details: { reason: "Yayından kaldırma gerekçesi uzun metin" },
          created_at: "2026-12-14T10:00:00Z",
        },
        {
          id: 31,
          action: "archived",
          actor_id: "u-1",
          details: { reason: "  Artık kullanılmadığı için arşivlendi.  " },
          created_at: "2026-12-15T10:00:00Z",
        },
        {
          id: 32,
          action: "archived",
          actor_id: "u-1",
          details: null,
          created_at: "2026-12-16T10:00:00Z",
        },
      ],
      actors,
    );

    expect(summary.entries[0]?.reason).toBeNull();
    expect(summary.entries[1]?.reason).toBe("Artık kullanılmadığı için arşivlendi.");
    expect(summary.entries[2]?.reason).toBe("Yayından kaldırma gerekçesi uzun metin");
  });

  it("sahiplik devri ve ekip rol değişikliğini üye adlarıyla biçimlendirir", () => {
    const users = new Map([
      ["u-1", "Ayşe Test"],
      ["u-2", "Deniz Devralan"],
    ]);
    const roles = new Map([
      ["frontend", "Frontend"],
      ["pm", "Ürün Yönetimi"],
    ]);

    const summary = buildProductHistorySummary(
      [
        {
          id: 80,
          action: "ownership_transferred",
          actor_id: "u-1",
          actor_name: "Ayşe Test",
          details: { previous_owner_id: "u-1", new_owner_id: "u-2" },
          created_at: "2026-12-17T08:00:00Z",
        },
        {
          id: 81,
          action: "member_role_changed",
          actor_id: "u-2",
          actor_name: "Deniz Devralan",
          details: { user_id: "u-1", previous_project_role: "frontend", project_role: "pm" },
          created_at: "2026-12-17T09:00:00Z",
        },
      ],
      new Map(),
      { users, project_roles: roles },
    );

    expect(summary.entries[0]?.notes).toEqual(["Üye: Ayşe Test"]);
    expect(summary.entries[0]?.changes).toEqual([
      { field: "project_role", field_label: "Proje rolü", from: "Frontend", to: "Ürün Yönetimi" },
    ]);
    expect(summary.entries[1]?.changes).toEqual([
      { field: "ownership", field_label: "Ürün Sahibi", from: "Ayşe Test", to: "Deniz Devralan" },
    ]);
  });

  it("details içindeki üye adları bulunamadığında veya boş olduğunda 'Bilinmeyen kullanıcı' döner", () => {
    const missingUserId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const blankNameUserId = "11111111-2222-3333-4444-555555555555";

    const summary = buildProductHistorySummary(
      [
        {
          id: 95,
          action: "member_added",
          actor_id: missingUserId,
          actor_name: null,
          details: { user_id: missingUserId },
          created_at: "2026-12-20T10:00:00Z",
        },
        {
          id: 96,
          action: "ownership_transferred",
          actor_id: blankNameUserId,
          actor_name: "",
          details: { previous_owner_id: missingUserId, new_owner_id: blankNameUserId },
          created_at: "2026-12-20T11:00:00Z",
        },
      ],
      new Map(),
      { users: new Map([[blankNameUserId, "   "]]) },
    );

    expect(summary.entries[0]?.changes).toEqual([
      {
        field: "ownership",
        field_label: "Ürün Sahibi",
        from: "Bilinmeyen kullanıcı",
        to: "Bilinmeyen kullanıcı",
      },
    ]);
    expect(summary.entries[1]?.notes).toEqual(["Üye: Bilinmeyen kullanıcı"]);
  });
});
