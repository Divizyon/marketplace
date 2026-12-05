/**
 * Ürün ekibi çalışma anı doğrulama (T-010 · US-1.3.1) — GEÇİCİ olarak elle yazıldı
 * (schemas.ts ile aynı not: doğrulama kütüphanesi henüz seçilmedi, AGENTS.md · Açık konular).
 *
 * Sunucu, ekran atlanmış olsa da sabit listeleri burada denetler (AGENTS.md · Mimari ve güvenlik):
 * proje rolü project_roles sözlüğünde, eklenecek kişi aktif katılımcı listesinde olmalı.
 * Veritabanı fonksiyonları kuralları ayrıca uygular; bu katman kullanıcıya alan hatası verir.
 */
import type { TeamField } from "./team-types";

export const TEAM_FIELDS = { userId: "user_id", projectRole: "project_role" } as const;

export const TEAM_ERRORS = {
  userRequired: "Eklenecek kişiyi seçin.",
  userInvalid: "Seçilen kişi aktif katılımcı listesinde yok.",
  roleRequired: "Proje rolünü seçin.",
  roleInvalid: "Geçersiz proje rolü.",
} as const;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

type Parsed<T> =
  { ok: true; data: T } | { ok: false; fieldErrors: Partial<Record<TeamField, string>> };

function read(formData: FormData, name: string): string {
  const raw = formData.get(name);
  return typeof raw === "string" ? raw.trim() : "";
}

function checkRole(role: string, allowedRoles: ReadonlySet<string>): string | undefined {
  if (!role) return TEAM_ERRORS.roleRequired;
  if (!allowedRoles.has(role)) return TEAM_ERRORS.roleInvalid;
  return undefined;
}

/** Üye ekleme: kişi (aktif katılımcı) ve proje rolü zorunlu (AC-1.3.1-01/02). */
export function parseNewMember(
  formData: FormData,
  allowed: { roles: ReadonlySet<string>; users: ReadonlySet<string> },
): Parsed<{ user_id: string; project_role: string }> {
  const userId = read(formData, TEAM_FIELDS.userId);
  const role = read(formData, TEAM_FIELDS.projectRole);
  const fieldErrors: Partial<Record<TeamField, string>> = {};

  if (!userId) fieldErrors.user_id = TEAM_ERRORS.userRequired;
  else if (!isUuid(userId) || !allowed.users.has(userId))
    fieldErrors.user_id = TEAM_ERRORS.userInvalid;

  const roleError = checkRole(role, allowed.roles);
  if (roleError) fieldErrors.project_role = roleError;

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return { ok: true, data: { user_id: userId, project_role: role } };
}

/** Rol güncelleme: üye kimliği ve sözlükteki rol (AC-1.3.1-02/03). Üyelik veritabanında denetlenir. */
export function parseRoleChange(
  formData: FormData,
  allowedRoles: ReadonlySet<string>,
): Parsed<{ user_id: string; project_role: string }> | { ok: false; invalidMember: true } {
  const userId = read(formData, TEAM_FIELDS.userId);
  if (!isUuid(userId)) return { ok: false, invalidMember: true };
  const role = read(formData, TEAM_FIELDS.projectRole);
  const roleError = checkRole(role, allowedRoles);
  if (roleError) return { ok: false, fieldErrors: { project_role: roleError } };
  return { ok: true, data: { user_id: userId, project_role: role } };
}

/** Üye çıkarma: yalnızca üye kimliği. */
export function parseMemberId(formData: FormData): string | null {
  const userId = read(formData, TEAM_FIELDS.userId);
  return isUuid(userId) ? userId : null;
}

/** "Ad Soyad"; ikisi de boşsa `null`. */
export function toFullName(name: string | null | undefined, surname: string | null | undefined) {
  const full = [name, surname]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return full || null;
}
