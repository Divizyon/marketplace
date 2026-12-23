// @vitest-environment node
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RecentPage from "../recent/page";
import SavedPage from "./page";

const { requireUser } = vi.hoisted(() => ({ requireUser: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/features/showcase/personal-actions", () => ({ read_personal_icons: vi.fn() }));

async function render(node: ReactNode) {
  const onError = vi.fn();
  const stream = await renderToReadableStream(node, { onError });
  await stream.allReady;
  return { html: await new Response(stream).text(), onError };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const pages = [
  ["/saved", () => <SavedPage />],
  ["/recent", () => <RecentPage />],
] as const;

describe("Kişisel liste sayfaları yalnız girişte (T-153)", () => {
  it.each(pages)("%s girişsiz açılırsa /login'e yönlendirilir", async (path, page) => {
    const { redirect } = await import("next/navigation");
    requireUser.mockImplementation(async (next: string) =>
      redirect(`/login?next=${encodeURIComponent(next)}`),
    );
    const { onError } = await render(page());

    expect(requireUser).toHaveBeenCalledWith(path);
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0][0].digest).toContain("NEXT_REDIRECT");
    expect(onError.mock.calls[0][0].digest).toContain(`/login?next=${encodeURIComponent(path)}`);
  });

  it.each(pages)("%s girişte yönlendirmeden açılır", async (path, page) => {
    requireUser.mockResolvedValue({ id: "seed-katilimci" });
    const { onError } = await render(page());

    expect(requireUser).toHaveBeenCalledWith(path);
    expect(onError).not.toHaveBeenCalled();
  });
});
