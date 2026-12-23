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
    matched_user_id: null,
  },
  {
    id: "g-2",
    product_id: "p-1",
    full_name: "Ece Demir",
    project_role: "design",
    project_role_label: "Tasarım",
    position: 1,
    matched_user_id: null,
  },
];

describe("GuestMembersEditor (T-090)", () => {
  it("hesapsız üyeleri adıyla listeler, Ekip üyesi ve ad izni göstermez (T-150)", () => {
    render(
      <GuestMembersEditor
        members={MEMBERS}
        roles={ROLES}
        upsertAction={vi.fn(async () => ({ success: true }))}
        removeAction={vi.fn(async () => ({ success: true }))}
        reorderAction={vi.fn(async () => ({ success: true }))}
      />,
    );

    expect(screen.getByText("Deniz Kaya")).toBeTruthy();
    expect(screen.getByText("Ece Demir")).toBeTruthy();
    expect(screen.queryByText(/Ekip üyesi/)).toBeNull();
    expect(screen.queryByText("Vitrinde adı görünsün")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
