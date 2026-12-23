// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PastProductFormOptions } from "../types";
import { PastProductForm } from "./PastProductForm";

afterEach(cleanup);

const OPTIONS: PastProductFormOptions = {
  categories: [
    { code: "productivity", label: "Verimlilik", unit: "yazilim" },
    { code: "short_film", label: "Kısa Film", unit: "animasyon" },
  ],
  platforms: [{ code: "web", label: "Web" }],
  sources: [
    { code: "independent", label: "Bağımsız" },
    { code: "sprint_case", label: "Sprint case" },
  ],
  maturity_levels: [{ code: "beta", label: "Beta", description: "Kullanıma açık test sürümü." }],
  technologies: [{ code: "nextjs", label: "Next.js" }],
  partners: [],
  periods: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "2024 Güz",
      starts_on: "2024-09-01",
      ends_on: "2024-12-31",
      is_current: false,
    },
  ],
  teams: [{ id: "22222222-2222-4222-8222-222222222222", name: "İzmir Takımı", is_active: false }],
  sprints: [
    {
      id: 1,
      name: "Sprint 1",
      label: "Sprint 1",
      iteration_name: null,
      starts_on: "2024-09-01",
      ends_on: "2024-09-14",
    },
  ],
};

describe("PastProductForm (T-086)", () => {
  it("yayımlama kontrol listesini, dönem/pasif ekip seçeneklerini ve yalnız sprint_case iken sprint alanını gösterir", () => {
    render(<PastProductForm options={OPTIONS} action={vi.fn(async () => ({ success: true }))} />);

    expect(screen.getByText("Yayımlama kontrol listesi")).toBeTruthy();
    expect(screen.getByText("İzmir Takımı (Pasif)")).toBeTruthy();
    expect(screen.getByText("2024 Güz")).toBeTruthy();
    expect(screen.queryByLabelText("Sprint")).toBeNull();

    fireEvent.change(screen.getByLabelText("Kaynak"), { target: { value: "sprint_case" } });
    expect(screen.getByLabelText("Sprint")).toBeTruthy();
  });

  it("kategorinin birimi Yazılım değilse Platform gizlenir, zorunlu sayılmaz ve kayıtlı değer korunur (T-157)", () => {
    const { container } = render(
      <PastProductForm
        options={OPTIONS}
        action={vi.fn(async () => ({ success: true }))}
        initial={{
          name: "Geçmiş Ürün",
          summary: null,
          description: null,
          category: "productivity",
          platform: "web",
          source: null,
          slug: null,
          partner_id: null,
          support_email: null,
          maturity: null,
          video_url: null,
          technologies: [],
          sprint_id: null,
          period_id: null,
          team_id: null,
        }}
      />,
    );
    expect(screen.getByLabelText("Platform")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Kategori"), { target: { value: "short_film" } });
    expect(screen.queryByLabelText("Platform")).toBeNull();
    const hidden = container.querySelector<HTMLInputElement>(
      'input[type="hidden"][name="platform"]',
    );
    expect(hidden?.value).toBe("web");

    fireEvent.change(screen.getByLabelText("Kategori"), { target: { value: "productivity" } });
    expect(screen.getByLabelText("Platform")).toHaveProperty("value", "web");
  });
});
