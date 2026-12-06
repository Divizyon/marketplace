import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewQueueFilters } from "./ReviewQueueFilters";

const sources = [
  { code: "program", label: "Program" },
  { code: "hackathon", label: "Hackathon" },
];

describe("ReviewQueueFilters", () => {
  it("durum ve kaynak filtrelerini URL değerleriyle gösterir, ekip filtresi pasif ve sprint gizlidir", () => {
    render(
      <ReviewQueueFilters filter={{ status: "revision", source: "hackathon" }} sources={sources} />,
    );

    expect(screen.getByLabelText("Durum")).toHaveValue("revision");
    expect(screen.getByLabelText("Kaynak")).toHaveValue("hackathon");
    expect(screen.getByLabelText("Başvuran ekip")).toBeDisabled();
    expect(screen.queryByLabelText(/sprint/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Temizle" })).toHaveAttribute("href", "/review");
  });

  it("aktif filtre yoksa Temizle linkini göstermez", () => {
    render(<ReviewQueueFilters filter={{}} sources={sources} />);

    expect(screen.getByLabelText("Durum")).toHaveValue("");
    expect(screen.getByLabelText("Kaynak")).toHaveValue("");
    expect(screen.queryByRole("link", { name: "Temizle" })).not.toBeInTheDocument();
  });
});
