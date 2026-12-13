// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GuestMemberRow, ProjectRoleOption } from "../types";
import { GuestMembersEditor } from "./GuestMembersEditor";

afterEach(cleanup);

const ROLES: ProjectRoleOption[] = [
  { code: "frontend", label: "Frontend" },
  { code: "design", label: "Tasarım" },
];

const MEMBERS: GuestMemberRow[] = [
  {
    id: "g-1",
    product_id: "p-1",
    full_name: "Deniz Kaya",
    project_role: "frontend",
    project_role_label: "Frontend",
    position: 0,
    show_name_in_showcase: false,
    name_visibility_granted_by: null,
    name_visibility_granted_at: null,
    matched_user_id: null,
  },
  {
    id: "g-2",
    product_id: "p-1",
    full_name: "Ece Demir",
    project_role: "design",
    project_role_label: "Tasarım",
    position: 1,
    show_name_in_showcase: true,
    name_visibility_granted_by: "u-admin",
    name_visibility_granted_at: "2026-12-13T10:00:00Z",
    matched_user_id: null,
  },
];

describe("GuestMembersEditor (T-090)", () => {
  it("kapalı izinde Ekip üyesi · rol, açık izinde düz metin ad ve izin tarihini gösterir", () => {
    render(
      <GuestMembersEditor
        members={MEMBERS}
        roles={ROLES}
        upsertAction={vi.fn(async () => ({ success: true }))}
        removeAction={vi.fn(async () => ({ success: true }))}
        reorderAction={vi.fn(async () => ({ success: true }))}
        visibilityAction={vi.fn(async () => ({ success: true }))}
      />,
    );

    expect(screen.getByText("Ekip üyesi · Frontend")).toBeTruthy();
    expect(screen.getByText("Ece Demir · Tasarım")).toBeTruthy();
    expect(screen.getByText("Kapalı")).toBeTruthy();
    expect(screen.getByText("Açık")).toBeTruthy();
    expect(screen.getByText(/İzin tarihi:/)).toBeTruthy();
  });
});
