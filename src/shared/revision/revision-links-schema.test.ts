import { describe, expect, it } from "vitest";
import { parseRevisionLinks, sortRevisionLinks } from "./revision-links-schema";

// Sentetik veri (repo public).
const demo = { link_type: "live_demo", title: "Demo", url: "https://demo.ornek.com" };
const docs = { link_type: "docs", title: "Belgeler", url: "https://docs.ornek.com" };

describe("parseRevisionLinks", () => {
  it("geçerli listeyi tür sırasıyla döner; boş liste geçerlidir", () => {
    expect(parseRevisionLinks([docs, demo])).toEqual([demo, docs]);
    expect(parseRevisionLinks([])).toEqual([]);
  });

  it.each([
    ["dizi değil", { links: [] }],
    ["aynı türden iki bağlantı", [demo, { ...demo, url: "https://b.ornek.com" }]],
    ["bilinmeyen tür", [{ ...demo, link_type: "web" }]],
    ["https değil", [{ ...demo, url: "http://demo.ornek.com" }]],
    ["boş başlık", [{ ...demo, title: "   " }]],
    ["fazla anahtar", [{ ...demo, check_status: "ok" }]],
    ["eksik anahtar", [{ link_type: "live_demo", url: "https://demo.ornek.com" }]],
    ["nesne olmayan öğe", ["https://demo.ornek.com"]],
  ])("%s → null", (_label, value) => {
    expect(parseRevisionLinks(value)).toBeNull();
  });
});

describe("sortRevisionLinks", () => {
  it("LINK_TYPES sırasına koyar, girdiyi değiştirmez", () => {
    const input = [docs, demo] as Parameters<typeof sortRevisionLinks>[0];
    expect(sortRevisionLinks(input).map((l) => l.link_type)).toEqual(["live_demo", "docs"]);
    expect(input[0]).toBe(docs);
  });
});
