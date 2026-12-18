// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluatePastProductPublishChecklist } from "../checklist";
import { PastProductLifecycleActions } from "./PastProductLifecycleActions";

const { archiveManagedProductAction } = vi.hoisted(() => ({
  archiveManagedProductAction: vi.fn<typeof import("../actions").archiveManagedProductAction>(
    async () => ({ success: true }),
  ),
}));

vi.mock("../../actions", () => ({
  unpublish_product: vi.fn(async () => ({ success: true })),
  archive_product: vi.fn(async () => ({ success: true })),
  unarchive_product: vi.fn(async () => ({ success: true })),
}));
vi.mock("../actions", () => ({
  publishPastDraftAction: vi.fn(async () => ({ success: true })),
  archiveManagedProductAction,
}));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const READY_CHECKLIST = evaluatePastProductPublishChecklist({
  name: "Geçmiş Ürün",
  summary: "Bu geçmiş dönem ürünü için yeterince uzun bir özet.",
  description: "Kısa açıklama.",
  category: "productivity",
  platform: "web",
  source: "independent",
  slug: "gecmis-urun",
  sprint_id: null,
  period_id: "11111111-1111-4111-8111-111111111111",
  team_id: "22222222-2222-4222-8222-222222222222",
});

describe("PastProductLifecycleActions (T-087)", () => {
  it("yayındaki üründe Yayından Kaldır, Arşivle ve Hesapsız üyeleri yönet işlemlerini gösterir", () => {
    render(
      <PastProductLifecycleActions
        product_id="p-1"
        product_name="Geçmiş Ürün"
        status="published"
        is_past_period={true}
        updated_at="2026-12-13T10:00:00Z"
        unpublish_reason={null}
        checklist={READY_CHECKLIST}
      />,
    );

    expect(screen.getByText("Yayında")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Yayından Kaldır" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Arşivle" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Hesapsız üyeleri yönet" })).toBeTruthy();
  });

  it("yayındaki üründe Arşivle en az 20 karakter gerekçe ister ve archiveManagedProductAction çağırır", async () => {
    const user = userEvent.setup();
    render(
      <PastProductLifecycleActions
        product_id="p-1"
        product_name="Geçmiş Ürün"
        status="published"
        is_past_period={true}
        updated_at="2026-12-13T10:00:00Z"
        unpublish_reason={null}
        checklist={READY_CHECKLIST}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Arşivle" }));
    const dialog = screen.getByRole("dialog", { name: "Ürünü arşivle" });
    const reason = within(dialog).getByRole("textbox", { name: "Gerekçe" });
    const confirm = within(dialog).getByRole("button", { name: "Arşivle" });
    expect(confirm).toBeDisabled();

    await user.type(reason, "Yirmi karakterden uzun arşivleme gerekçesi");
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    expect(archiveManagedProductAction).toHaveBeenCalledWith(
      "p-1",
      "2026-12-13T10:00:00Z",
      {},
      "Yirmi karakterden uzun arşivleme gerekçesi",
    );
  });

  it("bekleyen revizyon varsa arşivleme penceresinde Taslak notunu gösterir (T-087)", async () => {
    const user = userEvent.setup();
    render(
      <PastProductLifecycleActions
        product_id="p-1"
        product_name="Geçmiş Ürün"
        status="published"
        is_past_period={true}
        updated_at="2026-12-13T10:00:00Z"
        unpublish_reason={null}
        has_pending_revision={true}
        checklist={READY_CHECKLIST}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Arşivle" }));
    const dialog = screen.getByRole("dialog", { name: "Ürünü arşivle" });
    expect(
      within(dialog).getByText(
        "Bu ürünün bekleyen güncellemesi incelemeden çekilip Taslak olarak korunacak.",
      ),
    ).toBeTruthy();
  });

  it("yayından kaldırılmış üründe gerekçeyi ve yeniden yayımlama düğmesini gösterir", () => {
    render(
      <PastProductLifecycleActions
        product_id="p-1"
        product_name="Geçmiş Ürün"
        status="unpublished"
        is_past_period={true}
        updated_at="2026-12-13T10:00:00Z"
        unpublish_reason="Bağlantılar erişilemediği için geçici olarak kaldırıldı."
        checklist={READY_CHECKLIST}
      />,
    );

    expect(screen.getByText("Yayından Kaldırıldı")).toBeTruthy();
    expect(
      screen.getByText("Bağlantılar erişilemediği için geçici olarak kaldırıldı."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Yayımla" })).toBeTruthy();
  });

  it("arşivlenmiş üründe Yayına Al düğmesini gösterir", () => {
    render(
      <PastProductLifecycleActions
        product_id="p-1"
        product_name="Geçmiş Ürün"
        status="archived"
        is_past_period={true}
        updated_at="2026-12-13T10:00:00Z"
        unpublish_reason={null}
        checklist={READY_CHECKLIST}
      />,
    );

    expect(screen.getByText("Arşivlendi")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Yayına Al" })).toBeTruthy();
  });

  it("geçmiş dönem olmayan pasif ekip ürününde çalışmayacak yeniden yayımlama düğmesini göstermez", () => {
    render(
      <PastProductLifecycleActions
        product_id="p-1"
        product_name="Pasif Ekip Ürünü"
        status="unpublished"
        is_past_period={false}
        updated_at="2026-12-13T10:00:00Z"
        unpublish_reason="Gerekçe"
        checklist={READY_CHECKLIST}
      />,
    );

    expect(screen.queryByRole("button", { name: "Yayımla" })).toBeNull();
  });
});
