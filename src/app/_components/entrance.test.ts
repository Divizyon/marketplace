import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENTRANCE_SCRIPT } from "./entrance";

const html = document.documentElement;
/** Sayfa yüklemesi: işaret HTML'de yoktur, betik boyamadan önce çalışır. */
const load = (path: string) => {
  delete html.dataset.entrance;
  window.history.replaceState(null, "", path);
  new Function(ENTRANCE_SCRIPT)();
  return "entrance" in html.dataset;
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
  delete html.dataset.entrance;
  window.history.replaceState(null, "", "/");
});

describe("Vitrin girişi", () => {
  it("oturumda bir kez oynar", () => {
    expect(load("/")).toBe(true);
    expect(load("/")).toBe(false);
  });

  it("başka sayfada oynamaz, hakkı vitrine kalır", () => {
    expect(load("/showcase/urun")).toBe(false);
    expect(load("/?category=oyun")).toBe(true);
  });

  it("işaret 2 sn sonra kalkar", () => {
    load("/");
    vi.advanceTimersByTime(2000);
    expect("entrance" in html.dataset).toBe(false);
  });
});
