import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CollectionSummary } from "./CollectionSummary";

const SUMMARY = {
  product_count: 12,
  maturities: [{ label: "Beta", count: 8 }],
  categories: [{ label: "Web", count: 12 }],
  technologies: [],
};

describe("CollectionSummary (US-8.2.4)", () => {
  it("sayıyı ve dağılımları gösterir, boş grubu göstermez", () => {
    render(<CollectionSummary summary={SUMMARY} />);
    expect(screen.getByRole("region", { name: "Koleksiyon özeti" })).toHaveTextContent("12");
    expect(screen.getByText("Beta: 8")).toBeInTheDocument();
    expect(screen.getByText("Web: 12")).toBeInTheDocument();
    expect(screen.queryByText("En çok kullanılan teknolojiler")).not.toBeInTheDocument();
  });

  it("ürün yoksa çizilmez", () => {
    const { container } = render(<CollectionSummary summary={{ ...SUMMARY, product_count: 0 }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
