// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { read_color_theme } from "./color-theme";

const GLOBALS = readFileSync("src/app/globals.css", "utf8");
const THEME = readFileSync("src/features/collection/components/CollectionTheme.module.css", "utf8");

/** Bloktaki sabit renk tokenları ve `color-scheme`. */
function tokens(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {\n  color-scheme`);
  expect(start).toBeGreaterThan(-1);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...body.matchAll(/(color-scheme|--color-[a-z-]+):\s*(#[0-9a-f]{6}|light|dark)\b/g)].map(
      (m) => [m[1], m[2]],
    ),
  );
}

describe("koleksiyon renk teması", () => {
  it.each([
    [".light", ":root"],
    [".dark", ':root[data-theme="dark"]'],
  ])("%s değerleri sitenin temasıyla aynıdır", (theme, site) => {
    const expected = tokens(GLOBALS, site);
    expect(Object.keys(expected).length).toBeGreaterThan(10);
    expect(tokens(THEME, theme)).toEqual(expected);
  });

  it("listede olmayan kayıt seçilmemiş sayılır", () => {
    expect(["light", "dark", "mor", "", null].map(read_color_theme)).toEqual([
      "light",
      "dark",
      null,
      null,
      null,
    ]);
  });
});
