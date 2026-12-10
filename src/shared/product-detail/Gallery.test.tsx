import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vitest";
import { Gallery } from "./Gallery";

// jsdom <dialog> yöntemlerini uygulamaz: tarayıcı davranışının gereken kısmı taklit edilir.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

const images = [
  { id: "1", url: "https://depo.ornek.com/1" },
  { id: "2", url: "https://depo.ornek.com/2" },
  { id: "3", url: "https://depo.ornek.com/3" },
];

describe("Gallery", () => {
  it("kapalıyken her görseli bir kez çizer", () => {
    render(<Gallery images={images} productName="Örnek" />);
    expect(screen.getAllByRole("img")).toHaveLength(3);
  });

  it("tıklanan görseli pencerede büyütür, önceki/sonraki ile gezinir ve kapanır", async () => {
    const user = userEvent.setup();
    const { container } = render(<Gallery images={images} productName="Örnek" />);
    const dialog = container.querySelector("dialog")!;

    await user.click(screen.getByRole("button", { name: "Örnek görseli 2, büyüt" }));
    expect(dialog).toHaveAttribute("open");
    expect(dialog.querySelector("img")).toHaveAttribute("src", "https://depo.ornek.com/2");
    expect(screen.getByText("2 / 3")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sonraki" }));
    expect(dialog.querySelector("img")).toHaveAttribute("src", "https://depo.ornek.com/3");
    expect(screen.getByRole("button", { name: "Sonraki" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Önceki" }));
    expect(dialog.querySelector("img")).toHaveAttribute("src", "https://depo.ornek.com/2");

    await user.click(screen.getByRole("button", { name: "Kapat" }));
    expect(dialog).not.toHaveAttribute("open");
    expect(dialog.querySelector("img")).toBeNull();
  });

  it("ilk görselde Önceki pasiftir", async () => {
    const user = userEvent.setup();
    render(<Gallery images={images} productName="Örnek" />);
    await user.click(screen.getByRole("button", { name: "Örnek görseli 1, büyüt" }));
    expect(screen.getByRole("button", { name: "Önceki" })).toBeDisabled();
  });
});
