import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  parseSubmissionNotice,
  productNoticePath,
  SUBMISSION_NOTICES,
} from "../submission-notices";
import { SubmissionNotice } from "./SubmissionNotice";

describe("gönderim bilgisi (AC-1.5.2-03, 05, 06)", () => {
  it("yalnızca bilinen kodlar kabul edilir", () => {
    expect(parseSubmissionNotice("submitted")).toBe("submitted");
    expect(parseSubmissionNotice("withdraw_stale")).toBe("withdraw_stale");
    expect(parseSubmissionNotice("toString")).toBeNull();
    expect(parseSubmissionNotice(["submitted"])).toBeNull();
    expect(parseSubmissionNotice(undefined)).toBeNull();
  });

  it("adres ürün sayfasına kodla döner", () => {
    expect(productNoticePath("p1", "withdrawn")).toBe("/products/p1?notice=withdrawn");
  });

  it("mesajı gösterir; kod yoksa hiçbir şey göstermez", () => {
    const { rerender } = render(<SubmissionNotice notice="withdraw_stale" />);
    expect(screen.getByRole("status")).toHaveTextContent(SUBMISSION_NOTICES.withdraw_stale.text);
    rerender(<SubmissionNotice notice={null} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
