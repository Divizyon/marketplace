import { describe, expect, it } from "vitest";
import { REVISION_FIELDS } from "@/shared/revision/revision-fields";
import {
  is_version_text,
  parse_approval_input,
  parse_rejection_input,
  read_rejected_fields,
  read_rejection_reason,
} from "./schemas";

const ID = "00000000-0000-4000-8000-000000000001";
const V1 = "2026-12-08T10:00:00.123456+00:00";
const REASON_20 = "12345678901234567890";

describe("sürüm metni", () => {
  it("Supabase'in döndürdüğü tam ISO metnini ve SQL test biçimini kabul eder", () => {
    expect(is_version_text(V1)).toBe(true);
    expect(is_version_text("2026-12-08T01:00:00.123456Z")).toBe(true);
    expect(is_version_text("2026-12-08T01:00:00Z")).toBe(true);
  });

  it("SQL kanıt deseninin dışındaki biçimleri reddeder", () => {
    expect(is_version_text("2026-12-08 10:00:00.123456+00")).toBe(false);
    expect(is_version_text("2026-12-08T10:00:00.1234567+00:00")).toBe(false);
    expect(is_version_text("2026-12-08T10:00:00+0000")).toBe(false);
    expect(is_version_text(1765188000)).toBe(false);
  });
});

describe("parse_approval_input", () => {
  it("sürüm metnini aynen taşır; partner onayı yalnız true ise işaretli", () => {
    expect(parse_approval_input(ID, V1, true)).toEqual({
      ok: true,
      data: { id: ID, updated_at: V1, partner_approved: true },
    });
    expect(parse_approval_input(ID, V1, "true")).toMatchObject({
      data: { partner_approved: false },
    });
  });

  it("geçersiz kimlik ya da sürümde istek reddedilir", () => {
    expect(parse_approval_input("x", V1, true).ok).toBe(false);
    expect(parse_approval_input(ID, "dün", true).ok).toBe(false);
  });
});

describe("ret gerekçesi (≥ 20 karakter, kırpılmış düz metin)", () => {
  it("kırpar ve Unicode karakteriyle sayar", () => {
    expect(read_rejection_reason("  abc  ")).toEqual({ text: "abc", length: 3 });
    expect(read_rejection_reason("ğ".repeat(20)).length).toBe(20);
    expect(read_rejection_reason("😀".repeat(20)).length).toBe(20);
    expect(read_rejection_reason(undefined)).toEqual({ text: "", length: 0 });
  });

  it("kırpma sonrası 19 karakter reddedilir, 20 kabul edilir ve kırpılmış gönderilir", () => {
    const short = parse_rejection_input(ID, V1, `   ${REASON_20.slice(1)}   `, null);
    expect(short).toEqual({
      ok: false,
      state: { fieldErrors: { reason: "Gerekçe en az 20 karakter olmalı." } },
    });

    expect(parse_rejection_input(ID, V1, `\n ${REASON_20} \t`, undefined)).toEqual({
      ok: true,
      data: { id: ID, updated_at: V1, reason: REASON_20, rejected_fields: null },
    });
  });

  it("<b> gibi metin olduğu gibi düz metin olarak iletilir", () => {
    const reason = "<b>kalın</b> değil, düz metin gerekçe";
    expect(parse_rejection_input(ID, V1, reason, null)).toMatchObject({ data: { reason } });
  });
});

describe("işaretli alanlar · REVISION_FIELDS", () => {
  it("isteğe bağlı: verilmemiş ya da boşsa null", () => {
    expect(read_rejected_fields(undefined)).toBeNull();
    expect(read_rejected_fields(null)).toBeNull();
    expect(read_rejected_fields([])).toBeNull();
  });

  it("tekrarları atar, REVISION_FIELDS sırasına dizer", () => {
    expect(read_rejected_fields(["technologies", "name", "name"])).toEqual([
      "name",
      "technologies",
    ]);
    expect(read_rejected_fields([...REVISION_FIELDS].reverse())).toEqual(REVISION_FIELDS);
  });

  it("kümede olmayan ad (slug, maturity, images, links) ya da metin olmayan değer reddedilir", () => {
    for (const bad of [["slug"], ["maturity"], ["images"], ["links"], [1], "name", ["Name"]]) {
      expect(read_rejected_fields(bad)).toBeUndefined();
    }
    expect(parse_rejection_input(ID, V1, REASON_20, ["name", "slug"])).toEqual({
      ok: false,
      state: { fieldErrors: { rejected_fields: "İşaretlenen alanlar geçersiz." } },
    });
  });

  it("gerekçe ve alan hatası birlikte döner", () => {
    expect(parse_rejection_input(ID, V1, "kısa", ["x"])).toMatchObject({
      ok: false,
      state: { fieldErrors: { reason: expect.any(String), rejected_fields: expect.any(String) } },
    });
  });
});
