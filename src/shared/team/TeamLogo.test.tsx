import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { team_initials } from "./initials";
import { TeamLogo } from "./TeamLogo";

describe("TeamLogo (AC-7.3.2-02)", () => {
  it("logo yoksa baş harfleri gösterir", () => {
    render(<TeamLogo name="çınar ekibi" url={null} />);
    expect(screen.getByText("ÇE")).toBeInTheDocument();
  });

  it("logo açılamazsa baş harflere döner", () => {
    const { container } = render(<TeamLogo name="Örnek Ekip" url="https://ornek.test/a.png" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("ÖE")).toBeInTheDocument();
  });

  it("Türkçe büyük harf kuralını uygular, tek sözcükte iki harf alır", () => {
    expect(team_initials("istanbul ışık takımı")).toBe("İI");
    expect(team_initials("ilkler")).toBe("İL");
    expect(team_initials("  ")).toBe("?");
  });
});
