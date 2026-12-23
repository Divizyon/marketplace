import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { read_personal_icons } from "../personal-actions";
import { PersonalListView } from "./PersonalShelves";

vi.mock("../personal-actions", () => ({ read_personal_icons: vi.fn() }));

const PRODUCT = { slug: "mirnav", name: "Mırnav", summary: "Sentetik", category: "2D animasyon" };

afterEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe("PersonalListView", () => {
  it("kaydedilen ürünün görselini çizer", async () => {
    window.localStorage.setItem("dvz:saved", JSON.stringify([PRODUCT]));
    vi.mocked(read_personal_icons).mockResolvedValue({ mirnav: "https://imzali/kapak.webp" });
    const { container } = render(<PersonalListView list="saved" />);
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
    expect(read_personal_icons).toHaveBeenCalledExactlyOnceWith(["mirnav"]);
  });

  it("görseller okunamazsa baş harf kalır", async () => {
    window.localStorage.setItem("dvz:saved", JSON.stringify([PRODUCT]));
    vi.mocked(read_personal_icons).mockRejectedValue(new Error("ağ"));
    render(<PersonalListView list="saved" />);
    await waitFor(() => expect(read_personal_icons).toHaveBeenCalled());
    expect(screen.getByTestId("cover-placeholder")).toHaveTextContent("M");
  });

  it("boş listede görsel istemez", () => {
    render(<PersonalListView list="saved" />);
    expect(screen.getByText(/Henüz ürün kaydetmedin/)).toBeVisible();
    expect(read_personal_icons).not.toHaveBeenCalled();
  });
});
