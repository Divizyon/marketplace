import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NewProductButton } from "./NewProductButton";

describe("NewProductButton (AC-1.1.1-09)", () => {
  it("yetkili kullanıcıya /products/new bağlantısını gösterir", () => {
    render(<NewProductButton canCreate />);
    expect(screen.getByRole("link", { name: "Yeni Ürün Oluştur" })).toHaveAttribute(
      "href",
      "/products/new",
    );
  });

  it("yetkisiz kullanıcıya hiç göstermez", () => {
    render(<NewProductButton canCreate={false} />);
    expect(screen.queryByRole("link", { name: "Yeni Ürün Oluştur" })).toBeNull();
  });
});
