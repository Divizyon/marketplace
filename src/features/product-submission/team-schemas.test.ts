import { describe, expect, it } from "vitest";
import {
  isUuid,
  parseMemberId,
  parseNewMember,
  parseRoleChange,
  TEAM_ERRORS,
  toFullName,
} from "./team-schemas";

// Sentetik kimlikler ve rol kodları: gerçek sözlük değerleri koda yazılmaz.
const USER_A = "00000000-0000-4000-8000-00000000000a";
const USER_B = "00000000-0000-4000-8000-00000000000b";
const ROLES = new Set(["role_a", "role_b"]);
const USERS = new Set([USER_A]);

function form(values: Record<string, string>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => fd.set(k, v));
  return fd;
}

describe("parseNewMember", () => {
  it("aktif katılımcı ve sözlükteki rol geçerlidir", () => {
    expect(
      parseNewMember(form({ user_id: USER_A, project_role: "role_a" }), {
        roles: ROLES,
        users: USERS,
      }),
    ).toEqual({ ok: true, data: { user_id: USER_A, project_role: "role_a" } });
  });

  it("kişi ve rol zorunludur (AC-1.3.1-02)", () => {
    expect(parseNewMember(form({}), { roles: ROLES, users: USERS })).toEqual({
      ok: false,
      fieldErrors: { user_id: TEAM_ERRORS.userRequired, project_role: TEAM_ERRORS.roleRequired },
    });
  });

  it("aktif katılımcı listesinde olmayan kişi reddedilir (AC-1.3.1-01)", () => {
    const result = parseNewMember(form({ user_id: USER_B, project_role: "role_a" }), {
      roles: ROLES,
      users: USERS,
    });
    expect(result).toEqual({ ok: false, fieldErrors: { user_id: TEAM_ERRORS.userInvalid } });
  });

  it("uuid olmayan kimlik reddedilir", () => {
    const result = parseNewMember(form({ user_id: "abc", project_role: "role_a" }), {
      roles: ROLES,
      users: new Set(["abc"]),
    });
    expect(result).toEqual({ ok: false, fieldErrors: { user_id: TEAM_ERRORS.userInvalid } });
  });

  it("sözlükte olmayan rol reddedilir (ekran atlansa da)", () => {
    const result = parseNewMember(form({ user_id: USER_A, project_role: "hacker" }), {
      roles: ROLES,
      users: USERS,
    });
    expect(result).toEqual({ ok: false, fieldErrors: { project_role: TEAM_ERRORS.roleInvalid } });
  });
});

describe("parseRoleChange", () => {
  it("geçerli üye ve rol", () => {
    expect(parseRoleChange(form({ user_id: USER_B, project_role: "role_b" }), ROLES)).toEqual({
      ok: true,
      data: { user_id: USER_B, project_role: "role_b" },
    });
  });

  it("geçersiz üye kimliği alan hatası değil, geçersiz istektir", () => {
    expect(parseRoleChange(form({ user_id: "x", project_role: "role_b" }), ROLES)).toEqual({
      ok: false,
      invalidMember: true,
    });
  });

  it("boş rol alan hatasıdır", () => {
    expect(parseRoleChange(form({ user_id: USER_B, project_role: " " }), ROLES)).toEqual({
      ok: false,
      fieldErrors: { project_role: TEAM_ERRORS.roleRequired },
    });
  });
});

describe("yardımcılar", () => {
  it("parseMemberId yalnızca uuid kabul eder", () => {
    expect(parseMemberId(form({ user_id: USER_A }))).toBe(USER_A);
    expect(parseMemberId(form({ user_id: "1; drop" }))).toBeNull();
    expect(isUuid(undefined)).toBe(false);
  });

  it("toFullName ad ve soyadı birleştirir, boşsa null", () => {
    expect(toFullName(" Ayşe ", "Yılmaz")).toBe("Ayşe Yılmaz");
    expect(toFullName("Ayşe", null)).toBe("Ayşe");
    expect(toFullName("", " ")).toBeNull();
  });
});
