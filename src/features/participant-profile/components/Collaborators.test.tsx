// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Collaborator } from "../collaborators";
import { Collaborators } from "./Collaborators";

// Sentetik veri.
const PEOPLE: Collaborator[] = [
  {
    user_id: "00000000-0000-4000-8000-000000000002",
    name: "Deniz",
    surname: "Ak",
    photo_url: "https://example.invalid/u2.jpg",
    shared_product_count: 2,
  },
  {
    user_id: "00000000-0000-4000-8000-000000000003",
    name: "Cem",
    surname: "Kaya",
    photo_url: null,
    shared_product_count: 1,
  },
];

describe("Collaborators (T-113 · AC-7.1.3-03)", () => {
  it("kişi kartı: ad soyad, ortak ürün sayısı ve profil bağlantısı", () => {
    render(<Collaborators people={PEOPLE} />);
    const section = screen.getByRole("region", { name: "Birlikte çalıştıkları" });
    const links = within(section).getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/participants/00000000-0000-4000-8000-000000000002");
    expect(within(links[0]).getByText("Deniz Ak")).toBeInTheDocument();
    expect(within(links[0]).getByText("2 ortak ürün")).toBeInTheDocument();
  });

  it("fotoğraf varsa fotoğraf, yoksa robot; fotoğraf açılamazsa robota döner", () => {
    render(<Collaborators people={PEOPLE} />);
    const [first, second] = screen.getAllByRole("link");
    const photo = within(first).getByTestId("profile-photo");
    expect(photo).toHaveAttribute("src", "https://example.invalid/u2.jpg");
    expect(second.querySelector("svg")).toBeInTheDocument();
    expect(first.querySelector("svg")).not.toBeInTheDocument();

    fireEvent.error(photo);
    expect(within(first).queryByTestId("profile-photo")).not.toBeInTheDocument();
    expect(first.querySelector("svg")).toBeInTheDocument();
  });

  it("kişi yoksa bölüm başlığıyla birlikte çizilmez", () => {
    const { container } = render(<Collaborators people={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
