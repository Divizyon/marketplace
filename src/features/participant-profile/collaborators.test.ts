import { describe, expect, it } from "vitest";
import { buildCollaborators, sharedProductsText } from "./collaborators";

// Sentetik veri.
const ROW = {
  collaborator_id: "00000000-0000-4000-8000-000000000002",
  name: "Deniz",
  surname: "Ak",
  avatar_url: null,
  shared_product_count: 2,
  position: 1,
};

describe("buildCollaborators (T-113 · AC-7.1.3-03)", () => {
  it("görünümün position sırasını korur, kendi sınırı ya da süzgeci yoktur", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({
      ...ROW,
      collaborator_id: `id-${i}`,
      position: 8 - i,
    }));
    const people = buildCollaborators(rows, new Map());
    expect(people).toHaveLength(8);
    expect(people.map((p) => p.user_id)).toEqual(rows.map((r) => r.collaborator_id).reverse());
  });

  it("kimliği ya da adı eksik satırı atlar", () => {
    const people = buildCollaborators(
      [
        { ...ROW, collaborator_id: null },
        { ...ROW, collaborator_id: "id-2", name: " ", surname: null },
        { ...ROW, collaborator_id: "id-3", name: "Ece", surname: null },
      ],
      new Map(),
    );
    expect(people.map((p) => [p.user_id, p.name, p.surname])).toEqual([["id-3", "Ece", ""]]);
  });

  it("fotoğraf imzalı adresle eşlenir; imzası yoksa ya da fotoğraf gizliyse null", () => {
    const photos = new Map<string, string | null>([
      ["a.jpg", "https://example.invalid/a.jpg"],
      ["b.jpg", null],
    ]);
    const people = buildCollaborators(
      [
        { ...ROW, collaborator_id: "a", avatar_url: "a.jpg" },
        { ...ROW, collaborator_id: "b", avatar_url: "b.jpg" },
        { ...ROW, collaborator_id: "c", avatar_url: null },
      ],
      photos,
    );
    expect(people.map((p) => p.photo_url)).toEqual(["https://example.invalid/a.jpg", null, null]);
  });

  it("metin: '3 ortak ürün'", () => {
    expect(sharedProductsText(3)).toBe("3 ortak ürün");
  });
});
