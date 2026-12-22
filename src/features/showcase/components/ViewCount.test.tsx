import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ViewCount, formatViewCount } from "./ViewCount";

describe("ViewCount (T-140)", () => {
  it("kısa sayıyı gösterir, ekran okuyucuya tam cümleyi verir", () => {
    const { container } = render(<ViewCount count={1234} />);
    expect(screen.getByText("Son 30 günde 1.234 kez ziyaret edildi")).toBeInTheDocument();
    const visible = container.querySelector("span > span[aria-hidden]");
    expect(visible?.textContent).toBe(formatViewCount(1234));
  });

  it("küçük sayıları olduğu gibi, büyükleri kısaltarak yazar", () => {
    expect(formatViewCount(0)).toBe("0");
    expect(formatViewCount(950)).toBe("950");
    expect(formatViewCount(1200)).not.toBe("1200");
  });
});
