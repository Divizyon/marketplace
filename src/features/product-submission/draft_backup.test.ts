import { afterEach, describe, expect, it, vi } from "vitest";
import {
  read_draft_backup,
  read_draft_nav,
  remove_draft_backup,
  remove_draft_nav,
  write_draft_backup,
  write_draft_nav,
} from "./draft_backup";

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
    platforms: [],
    source: null,
    slug: null,
    partner_id: null,
    sprint_id: null,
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

  it("yönlendirme kaydı gerçek yedek sayılmaz; başka sekmenin daha eski yedeğini gizlemez", () => {
    write_draft_backup("hesap-a", "sekme-b", { ...backup, from_new: false, saved_at: 1 });
    write_draft_nav("hesap-a", product_id);

    expect(read_draft_backup("hesap-a", product_id)?.backup.saved_at).toBe(1);
    expect(read_draft_nav("hesap-a")?.product_id).toBe(product_id);
    remove_draft_nav("hesap-a", product_id);
    expect(read_draft_nav("hesap-a")).toBeUndefined();
    expect(read_draft_backup("hesap-a", product_id)?.backup.saved_at).toBe(1);
  });

  it("yalnız yönlendirme kaydı varken gerçek yedek bulunmaz; başka hesabın kaydı görünmez", () => {
    write_draft_nav("hesap-a", product_id);

    expect(read_draft_backup("hesap-a", product_id)).toBeUndefined();
    expect(read_draft_backup("hesap-a")).toBeUndefined();
    expect(read_draft_nav("hesap-b")).toBeUndefined();
  });

  it("eski biçimdeki navigation_only kaydını yedek saymaz", () => {
    write_draft_backup("hesap-a", "sekme-a", {
      ...backup,
      base_updated_at: "2026-12-05T10:00:00+00:00",
      navigation_only: true,
    } as Parameters<typeof write_draft_backup>[2]);

    expect(read_draft_backup("hesap-a", product_id)).toBeUndefined();
    expect(read_draft_backup("hesap-a")).toBeUndefined();
  });

  it("bozuk yönlendirme kaydını yok sayar ve depolama kapalıyken hata fırlatmaz", () => {
    localStorage.setItem(`marketplace:draft-nav:v1:hesap-a:${product_id}`, "bozuk");
    expect(read_draft_nav("hesap-a")).toBeUndefined();

    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Depolama erişimi yok", "SecurityError");
    });
    expect(read_draft_nav("hesap-a")).toBeUndefined();
    expect(() => write_draft_nav("hesap-a", product_id)).not.toThrow();
    expect(() => remove_draft_nav("hesap-a", product_id)).not.toThrow();
  });

  it("eski tekil platform yedeğini platforms dizisine çevirerek okur (T-001 geçiş uyumu)", () => {
    const legacy = {
      ...backup,
      values: {
        name: "Eski taslak",
        summary: null,
        description: null,
        category: null,
        platform: "web",
        source: null,
        slug: null,
        partner_id: null,
        sprint_id: null,
        maturity: null,
        support_email: null,
        technologies: [],
      },
    };
    localStorage.setItem(
      `marketplace:draft:v1:hesap-a:${product_id}:eski-sekme`,
      JSON.stringify(legacy),
    );
    expect(read_draft_backup("hesap-a", product_id)?.backup.values.platforms).toEqual(["web"]);
  });
});
