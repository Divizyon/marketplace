import { afterEach, describe, expect, it, vi } from "vitest";
import { read_draft_backup, remove_draft_backup, write_draft_backup } from "./draft_backup";

const product_id = "00000000-0000-4000-8000-000000000001";
const backup = {
  product_id,
  from_new: true,
  base_updated_at: null,
  saved_at: 1,
  values: {
    name: " Yerel değer ",
    summary: null,
    description: null,
    category: null,
    platform: null,
    source: null,
    slug: null,
    partner_id: null,
    maturity: null,
    support_email: null,
    technologies: ["t1"],
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("taslak yedeği", () => {
  it("aynı hesabın ürününü veya bekleyen yeni ürünü bulur", () => {
    write_draft_backup("hesap-a", "sekme-a", backup);

    expect(read_draft_backup("hesap-a", product_id)?.backup).toEqual(backup);
    expect(read_draft_backup("hesap-a")?.backup.product_id).toBe(product_id);
    expect(read_draft_backup("hesap-b", product_id)).toBeUndefined();
  });

  it("onaylanan yedeği temizlerken başka bir sekmenin veya daha yeni bir yazmanın verisini korur", () => {
    const first = write_draft_backup("hesap-a", "sekme-a", backup)!;
    write_draft_backup("hesap-a", "sekme-b", { ...backup, saved_at: 2 });
    const newer = write_draft_backup("hesap-a", "sekme-a", { ...backup, saved_at: 3 })!;

    remove_draft_backup(first);
    expect(read_draft_backup("hesap-a")?.backup.saved_at).toBe(3);
    remove_draft_backup(newer);
    expect(read_draft_backup("hesap-a")?.backup.saved_at).toBe(2);
  });

  it("bozuk veya erişilemeyen depolamada çalışmaya devam eder", () => {
    const entry = write_draft_backup("hesap-a", "sekme-a", backup)!;
    localStorage.setItem(entry.key, "bozuk");
    expect(read_draft_backup("hesap-a")).toBeUndefined();

    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Depolama erişimi yok", "SecurityError");
    });
    expect(read_draft_backup("hesap-a")).toBeUndefined();
    expect(write_draft_backup("hesap-a", "sekme-a", backup)).toBeUndefined();
    expect(() => remove_draft_backup(entry)).not.toThrow();
  });
});
