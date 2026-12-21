import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_BULK_ASSIGN_PRODUCTS } from "../schemas";
import {
  MATURITY_REQUIRES_PASSIVE_TEAM,
  PERIOD_NOT_FOUND_ERROR,
  type FillMissingInfoActionResult,
  type MissingInfoListResult,
  type MissingInfoProductRow,
} from "../types";
import { MissingInfoManager } from "./MissingInfoManager";
import { MissingInfoSection } from "./MissingInfoSection";

const routerRefresh = vi.fn();
const unstableRethrow = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
  unstable_rethrow: (error: unknown) => unstableRethrow(error),
}));

const requireProgramTeam = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  PROGRAM_TEAM_REQUIRED: "Bu sayfa yalnızca Program Ekibine açıktır.",
  requireProgramTeam: () => requireProgramTeam(),
}));

const listProductsWithMissingInfo = vi.fn();
vi.mock("../queries", () => ({
  listProductsWithMissingInfo: (filter: unknown) => listProductsWithMissingInfo(filter),
}));

const fillProductMissingInfoAction =
  vi.fn<(input: unknown) => Promise<FillMissingInfoActionResult>>();
vi.mock("../actions", () => ({
  fillProductMissingInfoAction: (input: unknown) => fillProductMissingInfoAction(input),
}));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

const PRODUCT_PASSIVE: MissingInfoProductRow = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Pasif Ekip Ürünü",
  slug: "pasif-ekip-urunu",
  status: "published",
  source: "sprint_case",
  team_id: "00000000-0000-4000-8000-000000000101",
  team_name: "Eski Ekip",
  team_is_active: false,
  sprint_id: null,
  sprint_label: null,
  period_id: null,
  period_name: null,
  maturity: null,
  updated_at: "2026-12-10T10:00:00Z",
  missing_team: false,
  missing_sprint: true,
  missing_period: true,
  missing_maturity: true,
  missing_category: false,
  missing_cover: false,
  missing_description: false,
  can_assign: true,
  can_assign_maturity: true,
};

const PRODUCT_ACTIVE: MissingInfoProductRow = {
  id: "00000000-0000-4000-8000-000000000002",
  name: "Aktif Ekip Ürünü",
  slug: "aktif-ekip-urunu",
  status: "published",
  source: "partner",
  team_id: null,
  team_name: null,
  team_is_active: null,
  sprint_id: null,
  sprint_label: null,
  period_id: "00000000-0000-4000-8000-0000000000b1",
  period_name: "2026 Güz",
  maturity: null,
  updated_at: "2026-12-10T09:00:00Z",
  missing_team: true,
  missing_sprint: false,
  missing_period: false,
  missing_maturity: true,
  missing_category: false,
  missing_cover: false,
  missing_description: false,
  can_assign: true,
  can_assign_maturity: false,
};

function makeData(overrides: Partial<MissingInfoListResult> = {}): MissingInfoListResult {
  return {
    items: [PRODUCT_PASSIVE, PRODUCT_ACTIVE],
    counts: {
      total: 2,
      team: 1,
      sprint: 1,
      period: 1,
      maturity: 2,
      category: 0,
      cover: 0,
      description: 0,
    },
    filtered_count: 2,
    teams: [
      { id: "00000000-0000-4000-8000-000000000102", name: "Squad 03", is_active: true },
      { id: "00000000-0000-4000-8000-000000000101", name: "Eski Ekip", is_active: false },
    ],
    periods: [
      {
        id: "00000000-0000-4000-8000-0000000000b1",
        name: "2026 Güz",
        starts_on: "2026-09-01",
        ends_on: "2026-12-31",
        is_current: true,
      },
    ],
    sprints: [
      {
        id: 4,
        name: "Sprint 4",
        iteration_name: "İterasyon 4",
        starts_on: "2026-12-07",
        ends_on: "2026-12-13",
        label: "Sprint 4",
      },
    ],
    maturity_levels: [
      { code: "demo", label: "Demo", description: "İlk çalışan prototip" },
      { code: "live", label: "Yayında", description: "Gerçek kullanıcıların erişimine açık" },
    ],
    ...overrides,
  };
}

describe("MissingInfoSection", () => {
  it("Program Ekibi değilse erişim mesajı gösterir ve sorgu çalıştırmaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("yetkisiz"));

    const element = await MissingInfoSection({ searchParams: Promise.resolve({}) });
    render(element);

    expect(listProductsWithMissingInfo).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Bu sayfa yalnızca Program Ekibine açıktır.",
    );
  });

  it("sorgu hatasında hata kutusu ve Tekrar dene bağlantısı gösterir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listProductsWithMissingInfo.mockResolvedValue({
      ok: false,
      error: "Eksik bilgili ürünler şu an yüklenemiyor.",
    });

    const element = await MissingInfoSection({ searchParams: Promise.resolve({ field: "team" }) });
    render(element);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Eksik bilgili ürünler şu an yüklenemiyor.",
    );
    expect(screen.getByRole("link", { name: "Tekrar dene" })).toHaveAttribute(
      "href",
      "/review/missing-info?field=team",
    );
  });
});

describe("MissingInfoManager", () => {
  it("tür filtresi, toplam sayı, ayrı sütunlar ve pasif ekip ayrımını gösterir (dönem sütunu dahil)", () => {
    render(<MissingInfoManager data={makeData()} activeField={null} />);

    expect(screen.getByText("Toplam 2 üründe eksik bilgi var.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tümü (2)" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Ekip (1)" })).toHaveAttribute(
      "href",
      "/review/missing-info?field=team",
    );
    expect(screen.getByRole("link", { name: "Sprint (1)" })).toHaveAttribute(
      "href",
      "/review/missing-info?field=sprint",
    );
    expect(screen.getByRole("link", { name: "Olgunluk (2)" })).toHaveAttribute(
      "href",
      "/review/missing-info?field=maturity",
    );

    expect(screen.getByRole("columnheader", { name: "Ürün adı" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Ekip" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Sprint" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Olgunluk" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Dönem" })).toBeInTheDocument();

    expect(screen.getByText("Eski Ekip")).toBeInTheDocument();
    expect(screen.getByText("Pasif")).toBeInTheDocument();
  });

  it("canAssignMaturity false olan üründe tekli atama dialogunda olgunluk pasif olur ve nedeni yazar", async () => {
    const user = userEvent.setup();
    render(<MissingInfoManager data={makeData()} activeField={null} />);

    await user.click(screen.getByRole("button", { name: "Aktif Ekip Ürünü için eksik bilgi ata" }));
    const dialog = screen.getByRole("dialog", { name: "Eksik bilgi ata" });
    const maturitySelect = within(dialog).getByLabelText("Olgunluk");

    expect(maturitySelect).toBeDisabled();
    expect(dialog).toHaveTextContent(MATURITY_REQUIRES_PASSIVE_TEAM);
    expect(within(dialog).getByRole("option", { name: "Eski Ekip (Pasif)" })).toBeInTheDocument();
  });

  it("canAssignMaturity true olan üründe olgunluk seçilebilir ve maturity_levels açıklaması görünür", async () => {
    const user = userEvent.setup();
    fillProductMissingInfoAction.mockResolvedValue({
      ok: true,
      data: {
        results: [
          {
            product_id: PRODUCT_PASSIVE.id,
            result: "updated",
            message: "Eksik bilgi güncellendi.",
            updated_at: "2026-12-11T09:00:00Z",
          },
        ],
        updated_count: 1,
        unchanged_count: 0,
        skipped_count: 0,
      },
    });

    render(<MissingInfoManager data={makeData()} activeField={null} />);

    await user.click(screen.getByRole("button", { name: "Pasif Ekip Ürünü için eksik bilgi ata" }));
    const dialog = screen.getByRole("dialog", { name: "Eksik bilgi ata" });
    const maturitySelect = within(dialog).getByLabelText("Olgunluk");

    expect(maturitySelect).toBeEnabled();
    await user.selectOptions(maturitySelect, "demo");
    expect(dialog).toHaveTextContent("İlk çalışan prototip");

    await user.click(within(dialog).getByRole("button", { name: "Kaydet" }));

    expect(fillProductMissingInfoAction).toHaveBeenCalledWith({
      product_ids: [PRODUCT_PASSIVE.id],
      team_id: null,
      sprint_id: null,
      maturity: "demo",
      period_id: null,
    });
    expect(await screen.findByRole("status")).toHaveTextContent("1 ürün güncellendi.");
    expect(routerRefresh).toHaveBeenCalledOnce();
  });

  it("toplu atamada seçili ürünlerden biri bile canAssignMaturity false ise olgunluk pasif olur ve sonuçlar özet + ürün bazlı listelenir", async () => {
    const user = userEvent.setup();
    fillProductMissingInfoAction.mockResolvedValue({
      ok: true,
      data: {
        results: [
          {
            product_id: PRODUCT_PASSIVE.id,
            result: "updated",
            message: "Eksik bilgi güncellendi.",
            updated_at: "2026-12-11T09:00:00Z",
          },
          {
            product_id: PRODUCT_ACTIVE.id,
            result: "sprint_not_applicable",
            message: "Sprint yalnızca sprint vakası ürünlerine atanabilir.",
            updated_at: null,
          },
        ],
        updated_count: 1,
        unchanged_count: 0,
        skipped_count: 1,
      },
    });

    render(<MissingInfoManager data={makeData()} activeField={null} />);

    await user.click(screen.getByLabelText("Tümünü seç"));
    await user.click(screen.getByRole("button", { name: "Seçilenlere ata" }));

    const dialog = screen.getByRole("dialog", { name: "Toplu eksik bilgi ata" });
    expect(within(dialog).getByLabelText("Olgunluk")).toBeDisabled();
    expect(dialog).toHaveTextContent(MATURITY_REQUIRES_PASSIVE_TEAM);
    expect(within(dialog).getByLabelText("Ekip")).toBeEnabled();
    expect(dialog).toHaveTextContent("Ekibi dolu 1 ürün atlanacak.");

    await user.selectOptions(within(dialog).getByLabelText("Sprint"), "4");
    await user.click(within(dialog).getByRole("button", { name: "Kaydet" }));

    expect(fillProductMissingInfoAction).toHaveBeenCalledWith({
      product_ids: [PRODUCT_PASSIVE.id, PRODUCT_ACTIVE.id],
      team_id: null,
      sprint_id: 4,
      maturity: null,
      period_id: null,
    });

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("1 ürün güncellendi.");
    expect(status).toHaveTextContent(
      "Aktif Ekip Ürünü: Sprint yalnızca sprint vakası ürünlerine atanabilir.",
    );
    expect(status).not.toHaveTextContent("Pasif Ekip Ürünü");
  });

  it("ekibi dolu üründe tekli atama dialogunda ekip pasif olur ve değiştirilemez notu yazar", async () => {
    const user = userEvent.setup();
    render(<MissingInfoManager data={makeData()} activeField={null} />);

    await user.click(screen.getByRole("button", { name: "Pasif Ekip Ürünü için eksik bilgi ata" }));
    const dialog = screen.getByRole("dialog", { name: "Eksik bilgi ata" });

    expect(within(dialog).getByLabelText("Ekip")).toBeDisabled();
    expect(dialog).toHaveTextContent("Ekip bir kez atanır, değiştirilemez.");
  });

  it("toplu atamada seçilenlerin tamamının ekibi doluysa ekip pasif olur", async () => {
    const user = userEvent.setup();
    const secondFilledTeamProduct: MissingInfoProductRow = {
      ...PRODUCT_PASSIVE,
      id: "00000000-0000-4000-8000-000000000003",
      name: "İkinci Dolu Ekip Ürünü",
      slug: "ikinci-dolu-ekip-urunu",
    };

    render(
      <MissingInfoManager
        data={makeData({
          items: [PRODUCT_PASSIVE, secondFilledTeamProduct],
          counts: {
            total: 2,
            team: 0,
            sprint: 2,
            period: 0,
            maturity: 2,
            category: 0,
            cover: 0,
            description: 0,
          },
          filtered_count: 2,
        })}
        activeField={null}
      />,
    );

    await user.click(screen.getByLabelText("Tümünü seç"));
    await user.click(screen.getByRole("button", { name: "Seçilenlere ata" }));

    const dialog = screen.getByRole("dialog", { name: "Toplu eksik bilgi ata" });
    expect(within(dialog).getByLabelText("Ekip")).toBeDisabled();
    expect(dialog).toHaveTextContent("Ekip bir kez atanır, değiştirilemez.");
    expect(dialog).not.toHaveTextContent("atlanacak");
  });

  it("200 üzeri seçimde uyarı gösterir ve toplu atamayı engeller", () => {
    const manyItems: MissingInfoProductRow[] = Array.from(
      { length: MAX_BULK_ASSIGN_PRODUCTS + 1 },
      (_, index) => ({
        ...PRODUCT_ACTIVE,
        id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        name: `Ürün ${index + 1}`,
      }),
    );

    render(
      <MissingInfoManager
        data={makeData({
          items: manyItems,
          counts: {
            total: manyItems.length,
            team: manyItems.length,
            sprint: 0,
            period: 0,
            maturity: 0,
            category: 0,
            cover: 0,
            description: 0,
          },
          filtered_count: manyItems.length,
        })}
        activeField={null}
      />,
    );

    fireEvent.click(screen.getByLabelText("Tümünü seç"));

    expect(screen.getByRole("alert")).toHaveTextContent("en fazla 200 ürün");
    expect(screen.getByRole("button", { name: "Seçilenlere ata" })).toBeDisabled();
  });

  it("boş durumlarda filtreye göre uygun mesaj ve temizleme bağlantısı gösterir", () => {
    const { rerender } = render(
      <MissingInfoManager
        data={makeData({
          items: [],
          counts: {
            total: 0,
            team: 0,
            sprint: 0,
            period: 0,
            maturity: 0,
            category: 0,
            cover: 0,
            description: 0,
          },
          filtered_count: 0,
        })}
        activeField={null}
      />,
    );
    expect(screen.getByText("Eksik bilgisi olan ürün yok.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Filtreyi temizle" })).not.toBeInTheDocument();

    rerender(
      <MissingInfoManager
        data={makeData({
          items: [],
          counts: {
            total: 1,
            team: 1,
            sprint: 0,
            period: 0,
            maturity: 0,
            category: 0,
            cover: 0,
            description: 0,
          },
          filtered_count: 0,
        })}
        activeField="sprint"
      />,
    );
    expect(screen.getByText("Bu türde eksik bilgisi olan ürün yok.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Filtreyi temizle" })).toHaveAttribute(
      "href",
      "/review/missing-info",
    );
  });
});

describe("MissingInfoManager · sprint hücresi (T-169)", () => {
  function sprintCells() {
    const header = screen.getByRole("columnheader", { name: "Sprint" });
    const index = within(header.closest("tr") as HTMLElement)
      .getAllByRole("columnheader")
      .indexOf(header);
    return screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[index].textContent);
  }

  it("Eksik, Gerekmiyor, Kaynak seçilmedi, etiket ve — durumlarını ayırır; Eksik sayısı filtre sayacına eşittir", () => {
    const items: MissingInfoProductRow[] = [
      { ...PRODUCT_PASSIVE, id: "00000000-0000-4000-8000-000000000021" },
      { ...PRODUCT_ACTIVE, id: "00000000-0000-4000-8000-000000000022", source: "project" },
      { ...PRODUCT_ACTIVE, id: "00000000-0000-4000-8000-000000000023", source: null },
      {
        ...PRODUCT_PASSIVE,
        id: "00000000-0000-4000-8000-000000000024",
        sprint_id: 4,
        sprint_label: "Sprint 4",
        missing_sprint: false,
      },
      {
        ...PRODUCT_PASSIVE,
        id: "00000000-0000-4000-8000-000000000025",
        sprint_id: 99,
        sprint_label: null,
        missing_sprint: false,
      },
    ];
    render(
      <MissingInfoManager
        data={makeData({
          items,
          counts: {
            total: 5,
            team: 2,
            sprint: 1,
            period: 3,
            maturity: 5,
            category: 0,
            cover: 0,
            description: 0,
          },
          filtered_count: 5,
        })}
        activeField={null}
      />,
    );

    const cells = sprintCells();
    expect(cells).toEqual(["Eksik", "Gerekmiyor", "Kaynak seçilmedi", "Sprint 4", "—"]);
    expect(cells.filter((text) => text === "Eksik")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Sprint (1)" })).toBeInTheDocument();
  });
});

describe("MissingInfoManager · dönem (T-092 · AC-6.3.1-02)", () => {
  it("Dönem filtresi sayısıyla görünür ve dönemsiz ürüne bağlanır", () => {
    render(<MissingInfoManager data={makeData()} activeField={null} />);
    const link = screen.getByRole("link", { name: "Dönem (1)" });
    expect(link).toHaveAttribute("href", "/review/missing-info?field=period");
  });

  it("Dönem sütununda eksik ürün 'Eksik' ve inceleme sayfasına 'Dönemi ata', dönemli ürün adıyla", () => {
    render(<MissingInfoManager data={makeData()} activeField={null} />);
    expect(screen.getByRole("columnheader", { name: "Dönem" })).toBeInTheDocument();

    const assign = screen.getByRole("link", { name: "Pasif Ekip Ürünü için dönemi ata" });
    expect(assign).toHaveAttribute("href", `/review/${PRODUCT_PASSIVE.id}`);
    // Dönem adı pencerelerdeki dönem seçeneğinde de geçer; tablo hücresiyle sınırlanır.
    expect(screen.getByRole("cell", { name: "2026 Güz" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Aktif Ekip Ürünü için dönemi ata" }),
    ).not.toBeInTheDocument();
  });
});

describe("MissingInfoManager · dönem ataması (T-085 · AC-5.2.3-01)", () => {
  const UPDATED_SUMMARY: FillMissingInfoActionResult = {
    ok: true,
    data: {
      results: [
        {
          product_id: PRODUCT_PASSIVE.id,
          result: "updated",
          message: "Eksik bilgi güncellendi.",
          updated_at: "2026-12-11T09:00:00Z",
        },
      ],
      updated_count: 1,
      unchanged_count: 0,
      skipped_count: 0,
    },
  };

  it("dönemsiz üründe tekli atamada dönem listesi listPeriods'tan gelir ve period_id gönderilir", async () => {
    const user = userEvent.setup();
    fillProductMissingInfoAction.mockResolvedValue(UPDATED_SUMMARY);
    render(<MissingInfoManager data={makeData()} activeField={null} />);

    await user.click(screen.getByRole("button", { name: "Pasif Ekip Ürünü için eksik bilgi ata" }));
    const dialog = screen.getByRole("dialog", { name: "Eksik bilgi ata" });
    const periodSelect = within(dialog).getByLabelText("Dönem");

    expect(periodSelect).toBeEnabled();
    expect(within(periodSelect).getByRole("option", { name: "2026 Güz" })).toBeInTheDocument();
    await user.selectOptions(periodSelect, "00000000-0000-4000-8000-0000000000b1");
    await user.click(within(dialog).getByRole("button", { name: "Kaydet" }));

    expect(fillProductMissingInfoAction).toHaveBeenCalledWith({
      product_ids: [PRODUCT_PASSIVE.id],
      team_id: null,
      sprint_id: null,
      maturity: null,
      period_id: "00000000-0000-4000-8000-0000000000b1",
    });
    expect(await screen.findByRole("status")).toHaveTextContent("1 ürün güncellendi.");
  });

  it("dönemi dolu üründe tekli atamada dönem pasif olur ve değiştirilemez notu yazar", async () => {
    const user = userEvent.setup();
    render(<MissingInfoManager data={makeData()} activeField={null} />);

    await user.click(screen.getByRole("button", { name: "Aktif Ekip Ürünü için eksik bilgi ata" }));
    const dialog = screen.getByRole("dialog", { name: "Eksik bilgi ata" });

    expect(within(dialog).getByLabelText("Dönem")).toBeDisabled();
    expect(dialog).toHaveTextContent("Dönem bir kez atanır, buradan değiştirilemez.");
  });

  it("toplu atamada dönem seçilebilir, dönemi dolu ürün sayısı notla yazılır", async () => {
    const user = userEvent.setup();
    fillProductMissingInfoAction.mockResolvedValue(UPDATED_SUMMARY);
    render(<MissingInfoManager data={makeData()} activeField={null} />);

    await user.click(screen.getByLabelText("Tümünü seç"));
    await user.click(screen.getByRole("button", { name: "Seçilenlere ata" }));
    const dialog = screen.getByRole("dialog", { name: "Toplu eksik bilgi ata" });
    const periodSelect = within(dialog).getByLabelText("Dönem");

    expect(periodSelect).toBeEnabled();
    expect(dialog).toHaveTextContent("Dönemi dolu 1 ürün atlanacak.");
    await user.selectOptions(periodSelect, "00000000-0000-4000-8000-0000000000b1");
    await user.click(within(dialog).getByRole("button", { name: "Kaydet" }));

    expect(fillProductMissingInfoAction).toHaveBeenCalledWith({
      product_ids: [PRODUCT_PASSIVE.id, PRODUCT_ACTIVE.id],
      team_id: null,
      sprint_id: null,
      maturity: null,
      period_id: "00000000-0000-4000-8000-0000000000b1",
    });
  });

  it("toplu atamada seçilenlerin tamamının dönemi doluysa dönem pasif olur", async () => {
    const user = userEvent.setup();
    const secondPeriodProduct: MissingInfoProductRow = {
      ...PRODUCT_ACTIVE,
      id: "00000000-0000-4000-8000-000000000004",
      name: "İkinci Dönemli Ürün",
      slug: "ikinci-donemli-urun",
    };
    render(
      <MissingInfoManager
        data={makeData({
          items: [PRODUCT_ACTIVE, secondPeriodProduct],
          counts: {
            total: 2,
            team: 2,
            sprint: 0,
            period: 0,
            maturity: 2,
            category: 0,
            cover: 0,
            description: 0,
          },
          filtered_count: 2,
        })}
        activeField={null}
      />,
    );

    await user.click(screen.getByLabelText("Tümünü seç"));
    await user.click(screen.getByRole("button", { name: "Seçilenlere ata" }));
    const dialog = screen.getByRole("dialog", { name: "Toplu eksik bilgi ata" });

    expect(within(dialog).getByLabelText("Dönem")).toBeDisabled();
    expect(dialog).toHaveTextContent("Dönem bir kez atanır, buradan değiştirilemez.");
  });

  it("silinmiş dönem (23503) hatasında pencere açık kalır ve anlaşılır mesaj gösterir", async () => {
    const user = userEvent.setup();
    fillProductMissingInfoAction.mockResolvedValue({ ok: false, error: PERIOD_NOT_FOUND_ERROR });
    render(<MissingInfoManager data={makeData()} activeField={null} />);

    await user.click(screen.getByRole("button", { name: "Pasif Ekip Ürünü için eksik bilgi ata" }));
    const dialog = screen.getByRole("dialog", { name: "Eksik bilgi ata" });
    await user.selectOptions(
      within(dialog).getByLabelText("Dönem"),
      "00000000-0000-4000-8000-0000000000b1",
    );
    await user.click(within(dialog).getByRole("button", { name: "Kaydet" }));

    expect(await within(dialog).findByText(PERIOD_NOT_FOUND_ERROR)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Eksik bilgi ata" })).toBeInTheDocument();
    expect(routerRefresh).not.toHaveBeenCalled();
  });

  it("satırdaki 'Dönemi ata' bağlantısı korunur", () => {
    render(<MissingInfoManager data={makeData()} activeField={null} />);
    expect(screen.getByRole("link", { name: "Pasif Ekip Ürünü için dönemi ata" })).toHaveAttribute(
      "href",
      `/review/${PRODUCT_PASSIVE.id}`,
    );
  });
});

describe("MissingInfoManager · sayfa ve toplu seçim (CU-z8r3fee69f)", () => {
  const rows = (count: number): MissingInfoProductRow[] =>
    Array.from({ length: count }, (_, index) => ({
      ...PRODUCT_ACTIVE,
      id: `00000000-0000-4000-8000-0000000003${String(index).padStart(2, "0")}`,
      name: `Satır ${index + 1}`,
    }));
  // Bu sayfada 5 satır var; süzgeçte toplam 8 ürün (diğer sayfalarda 3 satır).
  const page = () =>
    makeData({
      items: rows(5),
      counts: {
        total: 8,
        team: 8,
        sprint: 0,
        period: 0,
        maturity: 8,
        category: 0,
        cover: 0,
        description: 0,
      },
      filtered_count: 8,
    });

  it("Tümünü seç yalnız bu sayfadaki satırları seçer ve diğer sayfalardakilerin seçilmediğini söyler", async () => {
    render(<MissingInfoManager data={page()} activeField={null} />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Tümünü seç" }));
    expect(screen.getByText("5 ürün seçildi")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Tümünü seç bu sayfadaki atanabilir satırları kapsar; diğer sayfalardaki 3 satır seçilmez.",
      ),
    ).toBeInTheDocument();
  });

  it("tek sayfaya sığan listede sayfa uyarısı çıkmaz", () => {
    render(<MissingInfoManager data={makeData()} activeField={null} />);
    expect(screen.queryByText(/diğer sayfalardaki/)).toBeNull();
  });

  it("tür bağlantıları aramayı korur; sonuç yoksa aranan metinle mesaj verir", () => {
    const { rerender } = render(
      <MissingInfoManager data={page()} activeField={null} q="ıstanbul" />,
    );
    expect(screen.getByRole("link", { name: /^Ekip/ })).toHaveAttribute(
      "href",
      "/review/missing-info?field=team&q=%C4%B1stanbul",
    );
    rerender(<MissingInfoManager data={makeData({ items: [] })} activeField={null} q="ıstanbul" />);
    expect(screen.getByText("“ıstanbul” için sonuç bulunamadı.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Aramayı temizle" })).toBeInTheDocument();
  });
});

describe("MissingInfoManager · içerik eksikleri (T-172)", () => {
  const CONTENT_ONLY: MissingInfoProductRow = {
    ...PRODUCT_ACTIVE,
    id: "00000000-0000-4000-8000-000000000031",
    name: "Kapaksız Ürün",
    team_id: "00000000-0000-4000-8000-000000000101",
    team_name: "Squad 03",
    team_is_active: true,
    period_id: "00000000-0000-4000-8000-0000000000b1",
    period_name: "2026 Güz",
    maturity: "demo",
    missing_team: false,
    missing_sprint: false,
    missing_period: false,
    missing_maturity: false,
    missing_category: true,
    missing_cover: true,
    missing_description: true,
    can_assign: false,
  };
  const data = () =>
    makeData({
      items: [PRODUCT_PASSIVE, CONTENT_ONLY],
      counts: {
        total: 2,
        team: 0,
        sprint: 1,
        period: 1,
        maturity: 1,
        category: 1,
        cover: 1,
        description: 1,
      },
      filtered_count: 2,
    });

  it("üç yeni filtre sayısıyla ve ?field= adresiyle görünür", () => {
    render(<MissingInfoManager data={data()} activeField={null} />);
    for (const [name, field] of [
      ["Kategori (1)", "category"],
      ["Kapak (1)", "cover"],
      ["Açıklama (1)", "description"],
    ]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute(
        "href",
        `/review/missing-info?field=${field}`,
      );
    }
  });

  it("yalnız içerik eksiği olan satırda seçim kapalı, Ata yerine inceleme bağlantısı var", () => {
    render(<MissingInfoManager data={data()} activeField={null} />);
    expect(screen.getByRole("checkbox", { name: "Kapaksız Ürün ürününü seç" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Pasif Ekip Ürünü ürününü seç" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Kapaksız Ürün ürününü incele" })).toHaveAttribute(
      "href",
      `/review/${CONTENT_ONLY.id}`,
    );
    expect(
      screen.queryByRole("button", { name: "Kapaksız Ürün için eksik bilgi ata" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "İçerik" })).toBeInTheDocument();
    expect(screen.getByText("Kapak görseli yok")).toBeInTheDocument();
    expect(screen.getByText("Kategorisi Diğer")).toBeInTheDocument();
  });

  it("Tümünü seç atanamaz satırı seçmez", async () => {
    render(<MissingInfoManager data={data()} activeField={null} />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Tümünü seç" }));
    expect(screen.getByText("1 ürün seçildi")).toBeInTheDocument();
  });
});

describe("MissingInfoSection · arama (CU-z8r3fee69f)", () => {
  it("q doğrulanıp sorguya iletilir ve arama kutusu doludur", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listProductsWithMissingInfo.mockResolvedValue({ ok: true, data: makeData() });
    render(
      await MissingInfoSection({
        searchParams: Promise.resolve({ field: "team", q: "  ISTANBUL " }),
      }),
    );
    expect(listProductsWithMissingInfo).toHaveBeenCalledWith({ field: "team", q: "ISTANBUL" });
    expect(screen.getByRole("searchbox", { name: "Ürün ara" })).toHaveValue("ISTANBUL");
  });
});

describe("MissingInfoSection · sayfalama (CU-z8r3fee69f)", () => {
  it("yöneticiye yalnız o sayfanın 5 satırı gider; bağlantılar tür ve aramayı korur", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    const items = Array.from({ length: 8 }, (_, index) => ({
      ...PRODUCT_ACTIVE,
      id: `00000000-0000-4000-8000-0000000004${String(index).padStart(2, "0")}`,
      name: `Satır ${index + 1}`,
    }));
    listProductsWithMissingInfo.mockResolvedValue({
      ok: true,
      data: makeData({ items, filtered_count: 8 }),
    });
    render(
      await MissingInfoSection({
        searchParams: Promise.resolve({ field: "team", q: "x", page: "2" }),
      }),
    );
    expect(screen.getAllByRole("checkbox", { name: /ürününü seç/ })).toHaveLength(3);
    expect(screen.getByText("Sayfa 2 / 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/review/missing-info?field=team&q=x",
    );
  });
});
