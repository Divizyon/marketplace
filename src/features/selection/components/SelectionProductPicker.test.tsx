import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CANDIDATE_LIMIT_NOTICE, type SelectionCandidate } from "../types";
import { SelectionProductPicker } from "./SelectionProductPicker";

const CANDIDATES: SelectionCandidate[] = [
  {
    id: "p1",
    name: "İstanbul Rehberi",
    team_name: "Squad 03",
    maturity: "live",
    cover_url: "https://example.supabase.co/storage/v1/object/sign/kapak.webp?token=sentetik",
  },
  { id: "p2", name: "ışık Ölçer", team_name: null, maturity: "demo", cover_url: null },
];

function setup(props: Partial<Parameters<typeof SelectionProductPicker>[0]> = {}) {
  const onAdd = vi.fn();
  const onSearch = vi.fn();
  render(
    <SelectionProductPicker
      candidates={CANDIDATES}
      addedIds={new Set()}
      onAdd={onAdd}
      onSearch={onSearch}
      {...props}
    />,
  );
  return { user: userEvent.setup(), onAdd, onSearch };
}

function row(name: string) {
  return screen.getByText(name).closest("li")!;
}

describe("SelectionProductPicker", () => {
  it("yayındaki ürünleri kapak, ad, ekip ve olgunluk rozetiyle listeler (AC-4.1.2-01 · TS-F4.1-009)", () => {
    const { container } = render(
      <SelectionProductPicker
        candidates={CANDIDATES}
        addedIds={new Set()}
        onAdd={vi.fn()}
        onSearch={vi.fn()}
      />,
    );

    const first = row("İstanbul Rehberi");
    expect(within(first).getByText("Squad 03")).toBeInTheDocument();
    expect(within(first).getByText("Yayında")).toBeInTheDocument();
    expect(first.querySelector("img")).toHaveAttribute("src", CANDIDATES[0].cover_url);

    const second = row("ışık Ölçer");
    expect(within(second).getByText("Ekip atanmamış")).toBeInTheDocument();
    expect(within(second).getByText("Demo")).toBeInTheDocument();
    expect(within(second).getByTestId("cover-placeholder")).toHaveTextContent("I");
    expect(container.querySelectorAll("li")).toHaveLength(2);
  });

  it.each(["İstanbul", "istanbul", "ISTANBUL", "ıstanbul"])(
    "ad aramasını harf dönüştürmeden sunucuya iletir: %s (AC-4.1.2-02 · TS-F4.1-010)",
    async (query) => {
      const { user, onSearch } = setup();
      await user.type(screen.getByRole("searchbox", { name: "Ürün adıyla ara" }), `  ${query} `);
      await user.click(screen.getByRole("button", { name: "Ara" }));
      expect(onSearch).toHaveBeenCalledWith(query);
    },
  );

  it("liste 20 ürüne ulaşınca adıyla arama uyarısı çıkar; daha azında çıkmaz (AC-4.1.2-01)", () => {
    const twenty: SelectionCandidate[] = Array.from({ length: 20 }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Sentetik Ürün ${i + 1}`,
      team_name: null,
      maturity: "beta",
      cover_url: null,
    }));
    const { unmount } = render(
      <SelectionProductPicker
        candidates={twenty}
        addedIds={new Set()}
        onAdd={vi.fn()}
        onSearch={vi.fn()}
      />,
    );
    expect(
      screen.getByText("İlk 20 ürün gösteriliyor; aradığın ürün yoksa adıyla ara."),
    ).toBeInTheDocument();
    unmount();

    setup();
    expect(screen.queryByText(CANDIDATE_LIMIT_NOTICE)).not.toBeInTheDocument();
  });

  it("aramaya uyan ürün yoksa aranan adı ve sonraki adımı söyler (AC-4.1.2-02)", () => {
    setup({ candidates: [], query: "ıstanbul" });
    expect(
      screen.getByText("“ıstanbul” adında yayındaki ürün yok. Başka bir ad dene."),
    ).toBeInTheDocument();
  });

  it("eklenen ürünü 'Eklendi' olarak işaretler ve tekrar eklenmesine izin vermez (AC-4.1.2-03 · TS-F4.1-011)", async () => {
    const { user, onAdd } = setup({ addedIds: new Set(["p1"]) });

    const added = within(row("İstanbul Rehberi")).getByRole("button", { name: /eklendi/ });
    expect(added).toHaveTextContent("Eklendi");
    expect(added).toBeDisabled();
    await user.click(added);
    expect(onAdd).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "ışık Ölçer ürününü seçkiye ekle" }));
    expect(onAdd).toHaveBeenCalledWith(CANDIDATES[1]);
  });
});
