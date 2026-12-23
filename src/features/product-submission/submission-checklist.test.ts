import { describe, expect, it } from "vitest";
import { IMAGE_MESSAGES } from "./image-rules";
import { SLUG_FORMAT_ERROR } from "./schemas";
import {
  buildSubmissionChecklist,
  CHECKLIST_MESSAGES,
  type ChecklistInput,
  type ChecklistItem,
  IMAGES_ANCHOR,
  isSubmittable,
  missingRoleMessage,
  checklistElementId,
  PARTNER_SOURCE,
  readChecklistFields,
  SPRINT_SOURCE,
  toChecklistFields,
} from "./submission-checklist";
import type { ProductDraft } from "./types";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

const COMPLETE: ChecklistInput = {
  productId: PRODUCT_ID,
  fields: {
    name: "Örnek Ürün",
    summary: "Sentetik test ürünü için yeterince uzun özet.",
    description: "a".repeat(300),
    category: "education",
    platforms: "web",
    source: "sprint_case",
    slug: "ornek-urun",
    partner_id: null,
    sprint_id: "3",
  },
  links: [{ link_type: "live_demo", check_status: "ok" }],
  images: [{ kind: "cover" }, { kind: "gallery" }, { kind: "gallery" }],
  imagesUploading: false,
  team: { memberCount: 1, missingRoleCount: 0 },
};

const build = (patch: Partial<ChecklistInput> = {}) =>
  buildSubmissionChecklist({ ...COMPLETE, ...patch });

const item = (items: ChecklistItem[], id: string) => {
  const found = items.find((i) => i.id === id);
  if (!found) throw new Error(`madde yok: ${id}`);
  return found;
};

describe("buildSubmissionChecklist (AC-1.5.1-01)", () => {
  it("tüm maddeler tamamsa gönderilebilir", () => {
    const items = build();
    expect(items.every((i) => i.state === "done")).toBe(true);
    expect(isSubmittable(items)).toBe(true);
  });

  it("sprint yalnızca Sprint case'te, partner yalnızca partner projesinde (AC-1.5.1-01)", () => {
    const ids = build().map((i) => i.id);
    expect(ids).not.toContain("partner_id");
    expect(ids).toEqual([
      "name",
      "summary",
      "description",
      "category",
      "platforms",
      "source",
      "slug",
      "sprint_id",
      "links",
      "cover",
      "gallery",
      "members",
    ]);
  });

  it("boş alan eksik, kısa alan hatalı sayılır", () => {
    const items = build({ fields: { ...COMPLETE.fields, name: "  ", summary: "kısa" } });
    expect(item(items, "name")).toMatchObject({ state: "missing", message: "Ad zorunludur." });
    expect(item(items, "summary")).toMatchObject({
      state: "invalid",
      message: "Özet en az 20 karakter olmalı.",
    });
    expect(isSubmittable(items)).toBe(false);
  });

  it("üst sınırı aşan alan ve geçersiz sayfa adresi hatalıdır", () => {
    const items = build({
      fields: { ...COMPLETE.fields, name: "a".repeat(61), slug: "Örnek Ürün" },
    });
    expect(item(items, "name")).toMatchObject({
      state: "invalid",
      message: "Ad en fazla 60 karakter olabilir.",
    });
    expect(item(items, "slug")).toMatchObject({ state: "invalid", message: SLUG_FORMAT_ERROR });
  });

  it("alan maddesi formdaki alana götürür (AC-1.5.1-03)", () => {
    expect(item(build(), "description").target).toEqual({ kind: "field", field: "description" });
  });
});

describe("bağlantı maddesi (AC-1.5.1-02, AC-1.2.2-01)", () => {
  it("bağlantı yoksa eksik, bağlantılar sayfasına götürür", () => {
    const links = item(build({ links: [] }), "links");
    expect(links).toMatchObject({ state: "missing", message: CHECKLIST_MESSAGES.linkMissing });
    expect(links.target).toEqual({ kind: "page", href: `/products/${PRODUCT_ID}/links` });
  });

  it("kontrol edilmemiş bağlantı bekliyor sayılır, tamam sayılmaz", () => {
    const items = build({ links: [{ link_type: "app_store", check_status: null }] });
    expect(item(items, "links").state).toBe("pending");
    expect(isSubmittable(items)).toBe(false);
  });

  it("ulaşılamayan bağlantı hatalıdır", () => {
    const items = build({ links: [{ link_type: "play_store", check_status: "failed" }] });
    expect(item(items, "links")).toMatchObject({
      state: "invalid",
      message: CHECKLIST_MESSAGES.linkFailed,
    });
  });

  it("kaynak kod ve dokümantasyon bağlantısı yetmez", () => {
    const items = build({
      links: [
        { link_type: "source_code", check_status: "ok" },
        { link_type: "docs", check_status: "ok" },
      ],
    });
    expect(item(items, "links").state).toBe("missing");
  });

  it("çalışan bir bağlantı yeter, diğerinin hatası engellemez", () => {
    const items = build({
      links: [
        { link_type: "live_demo", check_status: "failed" },
        { link_type: "app_store", check_status: "ok" },
      ],
    });
    expect(item(items, "links").state).toBe("done");
  });
});

describe("görsel maddeleri (AC-1.2.1-01, AC-1.2.1-05)", () => {
  it("kapak ve galeri eksikse ikisi de eksik, görseller bölümüne götürür", () => {
    const items = build({ images: [{ kind: "gallery" }] });
    expect(item(items, "cover")).toMatchObject({
      state: "missing",
      message: IMAGE_MESSAGES.coverMissing,
      target: { kind: "section", id: IMAGES_ANCHOR },
    });
    expect(item(items, "gallery")).toMatchObject({
      state: "missing",
      message: "En az 2 galeri görseli ekleyin (1 eksik).",
    });
  });

  it("görseller okunamadıysa eksik denmez, okunamadı olarak bekler (#49)", () => {
    const items = build({ images: null });
    for (const id of ["cover", "gallery"]) {
      expect(item(items, id)).toMatchObject({
        state: "pending",
        message: CHECKLIST_MESSAGES.imagesUnavailable,
      });
    }
    expect(isSubmittable(items)).toBe(false);
  });

  it("bağlantılar ya da ekip okunamadıysa ilgili madde okunamadı olarak bekler", () => {
    const items = build({ links: null, team: null });
    expect(item(items, "links")).toMatchObject({
      state: "pending",
      message: CHECKLIST_MESSAGES.linksUnavailable,
      target: { kind: "page", href: `/products/${PRODUCT_ID}/links` },
    });
    expect(item(items, "members")).toMatchObject({
      state: "pending",
      message: CHECKLIST_MESSAGES.teamUnavailable,
    });
    expect(isSubmittable(items)).toBe(false);
  });

  it("yükleme sürerken eksik görsel maddesi bekliyor sayılır (AC-1.5.1-02)", () => {
    const items = build({ images: [{ kind: "cover" }], imagesUploading: true });
    expect(item(items, "cover").state).toBe("done");
    expect(item(items, "gallery")).toMatchObject({
      state: "pending",
      message: CHECKLIST_MESSAGES.imagesUploading,
    });
    expect(isSubmittable(items)).toBe(false);
  });
});

describe("partner maddesi (PO, 7 Ara)", () => {
  const partnerProject = (partner_id: string | null) =>
    build({ fields: { ...COMPLETE.fields, source: PARTNER_SOURCE, partner_id } });

  it("kaynak partner projesiyse partner seçilmeden gönderilemez", () => {
    const items = partnerProject(null);
    expect(item(items, "partner_id")).toMatchObject({
      state: "missing",
      message: CHECKLIST_MESSAGES.partnerMissing,
      target: { kind: "field", field: "partner_id" },
    });
    expect(isSubmittable(items)).toBe(false);
    // Kaynak maddesinin hemen ardından gelir.
    const ids = items.map((i) => i.id);
    expect(ids.indexOf("partner_id")).toBe(ids.indexOf("slug") + 1);
  });

  it("partner seçilince tamamdır", () => {
    const items = partnerProject("partner-1");
    expect(item(items, "partner_id").state).toBe("done");
    expect(isSubmittable(items)).toBe(true);
  });

  it("kaynak değişince partner maddesi listeden kalkar", () => {
    expect(partnerProject(null).map((i) => i.id)).toContain("partner_id");
    expect(
      build({ fields: { ...COMPLETE.fields, partner_id: null } }).map((i) => i.id),
    ).not.toContain("partner_id");
  });
});

describe("ürün ekibi maddesi (PO, 7 Ara · AC-1.3.1-02)", () => {
  it("üye yoksa eksik; ekip sayfasına odak parametresiyle götürür", () => {
    const members = item(build({ team: { memberCount: 0, missingRoleCount: 0 } }), "members");
    expect(members).toMatchObject({ state: "missing", message: CHECKLIST_MESSAGES.memberMissing });
    expect(members.target).toEqual({
      kind: "page",
      href: `/products/${PRODUCT_ID}/team?focus=team`,
    });
  });

  it("rolü seçilmemiş üye varsa eksik; ekip sayfasına götürür", () => {
    const items = build({ team: { memberCount: 3, missingRoleCount: 2 } });
    const members = item(items, "members");
    expect(members).toMatchObject({ state: "missing", message: missingRoleMessage(2) });
    expect(members.message).toContain("2 üyenin");
    expect(members.target).toEqual({ kind: "page", href: `/products/${PRODUCT_ID}/team` });
    expect(isSubmittable(items)).toBe(false);
  });

  it("yalnızca Ürün Sahibi varsa ve rolü seçiliyse tamamdır", () => {
    expect(item(build(), "members").state).toBe("done");
    expect(missingRoleMessage(1)).toContain("Bir üyenin");
  });
});

describe("readChecklistFields", () => {
  it("form alanlarını okur, olmayan alan null döner", () => {
    const fd = new FormData();
    fd.set("name", " Ad ");
    fd.set("slug", "ornek");
    const fields = readChecklistFields(fd);
    expect(fields.name).toBe(" Ad ");
    expect(fields.slug).toBe("ornek");
    expect(fields.category).toBeNull();
  });
});

describe("sprint maddesi (AC-1.5.1-01, PO 10 Ara)", () => {
  const sprintCase = (sprint_id: string | null) =>
    build({ fields: { ...COMPLETE.fields, source: SPRINT_SOURCE, sprint_id } });

  it("kaynak Sprint case ise sprint seçilmeden gönderilemez", () => {
    const items = sprintCase(null);
    expect(item(items, "sprint_id")).toMatchObject({
      label: "Sprint",
      state: "missing",
      message: CHECKLIST_MESSAGES.sprintMissing,
      target: { kind: "field", field: "sprint_id" },
    });
    expect(isSubmittable(items)).toBe(false);
  });

  it("boş seçim (select'in boş değeri) eksik sayılır", () => {
    expect(item(sprintCase("  "), "sprint_id").state).toBe("missing");
    expect(item(sprintCase(""), "sprint_id").state).toBe("missing");
  });

  it("sprint seçilince tamamdır", () => {
    const items = sprintCase("3");
    expect(item(items, "sprint_id")).toMatchObject({ state: "done", message: null });
    expect(isSubmittable(items)).toBe(true);
  });

  it("başka kaynakta sprint maddesi listede yer almaz", () => {
    const ids = build({ fields: { ...COMPLETE.fields, source: "program", sprint_id: null } }).map(
      (i) => i.id,
    );
    expect(ids).not.toContain("sprint_id");
  });

  it("partner projesinde partner var, sprint yok", () => {
    const ids = build({
      fields: { ...COMPLETE.fields, source: PARTNER_SOURCE, partner_id: "p-1", sprint_id: null },
    }).map((i) => i.id);
    expect(ids).toContain("partner_id");
    expect(ids).not.toContain("sprint_id");
  });

  it("formdan sprint_id okunur", () => {
    const data = new FormData();
    data.set("source", SPRINT_SOURCE);
    data.set("sprint_id", "7");
    expect(readChecklistFields(data)).toMatchObject({ source: SPRINT_SOURCE, sprint_id: "7" });
  });
});

describe("toChecklistFields ve checklistElementId", () => {
  it("taslaktaki sayı sprint metne çevrilir, boşlar null kalır", () => {
    const draft = {
      name: "Örnek",
      summary: null,
      description: null,
      category: null,
      platforms: [],
      source: SPRINT_SOURCE,
      slug: null,
      partner_id: null,
      sprint_id: 12,
      technologies: [],
      maturity: null,
      support_email: null,
    } as unknown as ProductDraft;
    const fields = toChecklistFields(draft);
    expect(fields.sprint_id).toBe("12");
    expect(fields.name).toBe("Örnek");
    expect(fields.summary).toBeNull();
    expect(toChecklistFields({ ...draft, sprint_id: null }).sprint_id).toBeNull();
  });

  it('sprint maddesi formdaki id="sprint" alanına gider; diğerleri alan adıyla', () => {
    expect(checklistElementId("sprint_id")).toBe("sprint");
    expect(checklistElementId("name")).toBe("name");
  });
});

describe("birime göre kontrol listesi (T-157)", () => {
  const VIDEO = { url: "https://vimeo.com/123456" };
  const NO_LINKS = { links: [] as ChecklistInput["links"] };
  const ids = (items: ChecklistItem[]) => items.map((i) => i.id);

  it("Yazılım: platform zorunlu, video bağlantının yerine geçmez", () => {
    const items = build({ ...NO_LINKS, unit: "yazilim", video: VIDEO });
    expect(ids(items)).toContain("platforms");
    expect(item(items, "links")).toMatchObject({
      state: "missing",
      label: "Çalışan demo ya da mağaza bağlantısı",
      message: CHECKLIST_MESSAGES.linkMissing,
    });
    const noPlatform = build({ unit: "yazilim", fields: { ...COMPLETE.fields, platforms: null } });
    expect(item(noPlatform, "platforms").state).toBe("missing");
  });

  it.each(["yeni_medya", "animasyon"])(
    "%s: platform listede yok, geçerli video bağlantı maddesini karşılar",
    (unit) => {
      const items = build({
        ...NO_LINKS,
        unit,
        video: VIDEO,
        fields: { ...COMPLETE.fields, platforms: null },
      });
      expect(ids(items)).not.toContain("platforms");
      expect(item(items, "links")).toMatchObject({
        state: "done",
        label: "Çalışan demo, mağaza bağlantısı ya da tanıtım videosu",
      });
      expect(isSubmittable(items)).toBe(true);
    },
  );

  it.each(["yeni_medya", "animasyon"])(
    "%s: bağlantı ve video yoksa mesaj videoyu da anar",
    (unit) => {
      expect(item(build({ ...NO_LINKS, unit }), "links")).toMatchObject({
        state: "missing",
        message: CHECKLIST_MESSAGES.linkOrVideoMissing,
      });
    },
  );

  it("geçersiz biçimdeki video sayılmaz", () => {
    const items = build({
      ...NO_LINKS,
      unit: "animasyon",
      video: { url: "https://www.dailymotion.com/video/x7tgad0" },
    });
    expect(item(items, "links").state).toBe("missing");
  });

  it("sunucuda ulaşılamayan video hatalıdır; çalışan bağlantı yine yeter", () => {
    const failed = { ...VIDEO, check_status: "failed" as const };
    expect(item(build({ ...NO_LINKS, unit: "yeni_medya", video: failed }), "links")).toMatchObject({
      state: "invalid",
      message: CHECKLIST_MESSAGES.videoFailed,
    });
    expect(item(build({ unit: "yeni_medya", video: failed }), "links").state).toBe("done");
  });

  it("demo/mağaza bağlantısı varsa karar onundur: çalışmayan bağlantıyı video karşılamaz (DB product_video_only_link)", () => {
    const failedDemo = {
      links: [{ link_type: "live_demo" as const, check_status: "failed" as const }],
    };
    expect(item(build({ ...failedDemo, unit: "animasyon", video: VIDEO }), "links")).toMatchObject({
      state: "invalid",
      message: CHECKLIST_MESSAGES.linkFailed,
    });
    const pendingDemo = { links: [{ link_type: "live_demo" as const, check_status: null }] };
    expect(item(build({ ...pendingDemo, unit: "animasyon", video: VIDEO }), "links").state).toBe(
      "pending",
    );
  });

  it("birimsiz kategori Yazılım sayılır (eski davranış)", () => {
    const items = build({ ...NO_LINKS, unit: null, video: VIDEO });
    expect(ids(items)).toContain("platforms");
    expect(item(items, "links").state).toBe("missing");
  });

  it("kategori değişip birim değişince liste yeni birime göre hesaplanır", () => {
    const base = { ...NO_LINKS, video: VIDEO, fields: { ...COMPLETE.fields, platforms: null } };
    const animation = build({ ...base, unit: "animasyon" });
    expect(isSubmittable(animation)).toBe(true);
    const software = build({ ...base, unit: "yazilim" });
    expect(item(software, "platforms").state).toBe("missing");
    expect(item(software, "links").state).toBe("missing");
    expect(isSubmittable(software)).toBe(false);
  });
});
