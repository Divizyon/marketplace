import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MarkdownDescription } from "./MarkdownDescription";

vi.mock("server-only", () => ({}));

describe("MarkdownDescription", () => {
  it("açıklamada başlık, vurgu, liste, kod ve HTTPS bağlantısı gösterir", () => {
    const { container } = render(
      <MarkdownDescription
        source={
          "# Özellikler\n\n**Kalın** ve *vurgulu*\n\n- Bir seçenek\n\n`kod`\n\n[Rehber](https://example.com/docs)"
        }
      />,
    );
    expect(screen.getByRole("heading", { name: "Özellikler", level: 2 })).toBeInTheDocument();
    expect(container.querySelector("strong")).toHaveTextContent("Kalın");
    expect(container.querySelector("em")).toHaveTextContent("vurgulu");
    expect(screen.getByRole("listitem")).toHaveTextContent("Bir seçenek");
    expect(container.querySelector("code")).toHaveTextContent("kod");
    expect(screen.getByRole("link", { name: "Rehber" })).toHaveAttribute(
      "href",
      "https://example.com/docs",
    );
  });

  it("HTML ve görsel öğelerini atlar, HTTPS dışındaki bağlantıların metnini korur", () => {
    const { container } = render(
      <MarkdownDescription
        source={[
          "<aside>Ham HTML</aside>",
          "![Dış görsel](https://example.com/image.png)",
          "[HTTP](http://example.com) [Göreli](/products) [Başka protokol](mailto:test@example.com)",
        ].join("\n\n")}
      />,
    );
    expect(container.querySelector("aside, img, a")).toBeNull();
    expect(container).toHaveTextContent("HTTP Göreli Başka protokol");
  });
});
