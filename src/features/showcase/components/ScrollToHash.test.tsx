import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScrollToHash } from "./ScrollToHash";

function setup(hash: string) {
  window.location.hash = hash;
  const target = document.createElement("section");
  target.id = "bolum";
  target.scrollIntoView = vi.fn();
  document.body.append(target);
  render(<ScrollToHash id="bolum" />);
  return target.scrollIntoView;
}

afterEach(() => {
  document.getElementById("bolum")?.remove();
  window.location.hash = "";
});

describe("ScrollToHash", () => {
  it("adres bu bölümü gösteriyorsa bölüme kaydırır", () => {
    expect(setup("#bolum")).toHaveBeenCalledOnce();
  });

  it("başka adreste kaydırmaz", () => {
    expect(setup("#baska")).not.toHaveBeenCalled();
  });
});
