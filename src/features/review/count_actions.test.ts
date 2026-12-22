import { expect, it, vi } from "vitest";
import { read_waiting_counts } from "./count_actions";

const { getSessionUser, canViewProgramPanel, waiting_counts } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  canViewProgramPanel: vi.fn(),
  waiting_counts: vi.fn(() => ({ queue: Promise.resolve(3), comments: Promise.resolve(null) })),
}));
vi.mock("@/lib/auth/session", () => ({ getSessionUser }));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel }));
vi.mock("./review_counts", () => ({ waiting_counts }));

it.each([
  ["oturum yok", null, true],
  ["Program Ekibi değil", { id: "seed" }, false],
])("%s: sayı okunmaz", async (_, user, allowed) => {
  getSessionUser.mockResolvedValue(user);
  canViewProgramPanel.mockResolvedValue(allowed);
  expect(await read_waiting_counts()).toBeNull();
  expect(waiting_counts).not.toHaveBeenCalled();
});

it("Program Ekibi: yalnız kuyruk ve yorum sayısı döner", async () => {
  getSessionUser.mockResolvedValue({ id: "seed" });
  canViewProgramPanel.mockResolvedValue(true);
  expect(await read_waiting_counts()).toEqual({ queue: 3, comments: null });
});
