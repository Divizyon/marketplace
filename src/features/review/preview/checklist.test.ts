import { describe, expect, it } from "vitest";
import {
  buildSubmissionChecklist,
  CHECKLIST_MESSAGES,
  type ChecklistInput,
  type ChecklistItem,
} from "@/shared/product-rules/submission-checklist";
import {
  galleryMissingMessage,
  missingRoleReviewMessage,
  REVIEW_CHECKLIST_MESSAGES,
  toReviewChecklist,
} from "./checklist";

// Sentetik veri (repo public).
const complete: ChecklistInput = {
  productId: "00000000-0000-4000-8000-000000000001",
  fields: {
    name: "Örnek Ürün",
    summary: "Yirmi karakterden uzun bir özet",
    description: "a".repeat(300),
    category: "web",
    platforms: "web",
    source: "program",
    slug: "ornek-urun",
    partner_id: null,
    sprint_id: null,
  },
  links: [{ link_type: "live_demo", check_status: "ok" }],
  images: [{ kind: "cover" }, { kind: "gallery" }, { kind: "gallery" }],
  imagesUploading: false,
  team: { memberCount: 2, missingRoleCount: 0 },
};

const context = { galleryCount: 2, missingRoleCount: 0 };

function review(input: Partial<ChecklistInput>, ctx = context) {
  const items = toReviewChecklist(buildSubmissionChecklist({ ...complete, ...input }), ctx);
  return Object.fromEntries(items.map((item) => [item.id, item]));
}

describe("toReviewChecklist", () => {
  it("tamam maddelerde mesaj yok; düzenleme hedefi istemciye gitmez", () => {
    const items = toReviewChecklist(buildSubmissionChecklist(complete), context);
    expect(items.every((item) => item.state === "done" && item.message === null)).toBe(true);
    for (const item of items)
      expect(Object.keys(item).sort()).toEqual(["id", "label", "message", "state"]);
    expect(JSON.stringify(items)).not.toMatch(/\/products\/|focus=team|urun-gorselleri/);
  });

  it("alan maddelerinin mesajları olduğu gibi kalır", () => {
    const items = review({
      fields: { ...complete.fields, name: null, summary: "Kısa özet", source: "partner_project" },
    });
    expect(items.name.message).toBe("Ad zorunludur.");
    expect(items.summary.message).toBe("Özet en az 20 karakter olmalı.");
    expect(items.partner_id.message).toBe(CHECKLIST_MESSAGES.partnerMissing);
  });

  it("bağlantı mesajları nötr", () => {
    expect(review({ links: [] }).links.message).toBe(REVIEW_CHECKLIST_MESSAGES.linkMissing);
    expect(review({ links: [{ link_type: "app_store", check_status: null }] }).links.message).toBe(
      REVIEW_CHECKLIST_MESSAGES.linkPending,
    );
    expect(
      review({ links: [{ link_type: "live_demo", check_status: "failed" }] }).links.message,
    ).toBe(REVIEW_CHECKLIST_MESSAGES.linkFailed);
    expect(review({ links: null }).links.message).toBe(REVIEW_CHECKLIST_MESSAGES.linksUnavailable);
  });

  it("görsel mesajları nötr; galeri sayısı gösterilir", () => {
    const items = review({ images: [{ kind: "gallery" }] }, { ...context, galleryCount: 1 });
    expect(items.cover).toMatchObject({
      state: "missing",
      message: REVIEW_CHECKLIST_MESSAGES.coverMissing,
    });
    expect(items.gallery).toMatchObject({ state: "missing", message: galleryMissingMessage(1) });
    expect(galleryMissingMessage(1)).toBe("Galeride 1 görsel var, en az 2 gerekli.");

    const unavailable = review({ images: null });
    expect(unavailable.cover.message).toBe(REVIEW_CHECKLIST_MESSAGES.imagesUnavailable);
    expect(unavailable.gallery.message).toBe(REVIEW_CHECKLIST_MESSAGES.imagesUnavailable);
  });

  it("ekip mesajları nötr", () => {
    expect(
      review({ team: { memberCount: 3, missingRoleCount: 2 } }, { ...context, missingRoleCount: 2 })
        .members.message,
    ).toBe(missingRoleReviewMessage(2));
    expect(review({ team: null }).members).toMatchObject({
      state: "pending",
      message: REVIEW_CHECKLIST_MESSAGES.teamUnavailable,
    });
    expect(review({ team: { memberCount: 0, missingRoleCount: 0 } }).members.message).toBe(
      REVIEW_CHECKLIST_MESSAGES.memberMissing,
    );
  });

  it("hiçbir mesaj ürün ekibine talimat içermez", () => {
    const items = toReviewChecklist(
      buildSubmissionChecklist({
        ...complete,
        links: [],
        images: [],
        team: { memberCount: 1, missingRoleCount: 1 },
      }),
      { galleryCount: 0, missingRoleCount: 1 },
    );
    for (const item of items) {
      expect(item.message ?? "").not.toMatch(/ekleyin|seçin|düzeltin|sayfasından|kontrol edin/);
    }
  });

  it("tanınmayan madde mesajsız döner", () => {
    const unknown: ChecklistItem = {
      id: "sprint",
      label: "Sprint",
      state: "missing",
      message: "Sprint seçin.",
      target: { kind: "page", href: "/products/x" },
    };
    expect(toReviewChecklist([unknown], context)).toEqual([
      { id: "sprint", label: "Sprint", state: "missing", message: null },
    ]);
  });
});
