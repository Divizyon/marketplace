import { describe, expect, it } from "vitest";
import { INVALID_FORM, parse_identity_form, parse_removal_form, parse_team_image } from "./schemas";

const TEAM = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const FILE = "10000000-0000-4000-8000-000000000001.png";
const VERSION = "2026-12-16T09:30:00.123456+00:00";

function form(values: Record<string, string | string[] | File>) {
  const form_data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const item of Array.isArray(value) ? value : [value]) form_data.append(name, item);
  }
  return form_data;
}
const identity = (values: Record<string, string> = {}) =>
  parse_identity_form(
    TEAM,
    form({ expected_updated_at: VERSION, logo_path: "", cover_path: "", story: "", ...values }),
  );

describe("parse_identity_form", () => {
  it("boş alanlar görseli ve metni kaldırır; sürüm olduğu gibi taşınır", () => {
    expect(identity()).toEqual({
      ok: true,
      data: { expected_updated_at: VERSION, logo_path: null, cover_path: null, story: null },
    });
  });

  it("yalnız ekibin kendi klasöründeki dosyayı kabul eder (AC-7.3.2-02)", () => {
    expect(identity({ logo_path: `${TEAM}/${FILE}` })).toMatchObject({
      ok: true,
      data: { logo_path: `${TEAM}/${FILE}` },
    });
    for (const logo_path of [`${OTHER}/${FILE}`, `${TEAM}/../${FILE}`, `${TEAM}/a.svg`, FILE]) {
      expect(identity({ logo_path })).toEqual({ ok: false, error: INVALID_FORM });
    }
  });

  it("hikâyede 600 karakter sınırı emoji ve satır sonunu tek karakter sayar (AC-7.3.2-03)", () => {
    expect(identity({ story: "🙂".repeat(600) }).ok).toBe(true);
    expect(identity({ story: `${"a".repeat(599)}\r\nb` })).toMatchObject({ ok: false });
    expect(identity({ story: "a\r\nb" })).toMatchObject({ data: { story: "a\nb" } });
    expect(identity({ story: "a".repeat(601) })).toMatchObject({
      story_error: "Hikâye en fazla 600 karakter olabilir.",
    });
  });

  it("sürümsüz istek reddedilir", () => {
    expect(identity({ expected_updated_at: "" })).toEqual({ ok: false, error: INVALID_FORM });
  });
});

describe("parse_removal_form (AC-7.3.2-04)", () => {
  it("en az bir bilinen alan ister; gerekçe isteğe bağlıdır", () => {
    expect(parse_removal_form(form({ reason: "x" })).ok).toBe(false);
    expect(parse_removal_form(form({ fields: "slug" })).ok).toBe(false);
    expect(parse_removal_form(form({ fields: ["story", "logo"], reason: "  " }))).toEqual({
      ok: true,
      data: { fields: ["logo", "story"], reason: null },
    });
    expect(parse_removal_form(form({ fields: "logo", reason: "a".repeat(501) })).ok).toBe(false);
  });
});

describe("parse_team_image", () => {
  const file = new File(["x"], "logo.png", { type: "image/png" });
  const crop = { crop_x: "0", crop_y: "0", crop_width: "256", crop_height: "256" };

  it("tür, dosya ve kırpma alanı zorunludur", () => {
    expect(parse_team_image(form({ kind: "logo", file, ...crop }))).toMatchObject({
      ok: true,
      data: { kind: "logo", crop: { x: 0, y: 0, width: 256, height: 256 } },
    });
    expect(parse_team_image(form({ kind: "gallery", file, ...crop })).ok).toBe(false);
    expect(parse_team_image(form({ kind: "logo", ...crop })).ok).toBe(false);
    expect(parse_team_image(form({ kind: "logo", file })).ok).toBe(false);
  });
});
