// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReviewLayout from "../../layout";
import NewSelectionPage from "./page";

const { createClient, rpc, requireUser } = vi.hoisted(() => {
  const rpc = vi.fn();
  const createClient = vi.fn(async () => ({ schema: () => ({ rpc }) }));
  const requireUser = vi.fn();
  return { createClient, rpc, requireUser };
});

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));
vi.mock("@/features/selection/actions", () => ({
  createSelection: vi.fn(),
  checkSameSelectionTitle: vi.fn(),
}));

const MESSAGE = "Bu sayfa yalnızca Program Ekibine açıktır.";

async function render() {
  const onError = vi.fn();
  const stream = await renderToReadableStream(
    <ReviewLayout>
      <NewSelectionPage />
    </ReviewLayout>,
    { onError },
  );
  await stream.allReady;
  return { html: await new Response(stream).text(), onError };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({ id: "seed-katilimci" });
});

describe("Yeni seçki ekranına erişim (AC-4.1.1-01 · TS-F4.1-002)", () => {
  it("Program Ekibi olmayan kullanıcı yetki hatası görür, form render edilmez", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { html, onError } = await render();

    expect(onError).not.toHaveBeenCalled();
    expect(html).toContain('role="alert"');
    expect(html).toContain(MESSAGE);
    expect(html).not.toContain("Yeni seçki");
    expect(html).not.toContain('name="title"');
  });

  it("Program Ekibi üyesi formu görür; seçki id'si gizli alanda gelir", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { html, onError } = await render();

    expect(onError).not.toHaveBeenCalled();
    expect(html).not.toContain(MESSAGE);
    expect(html).toContain("Yeni seçki");
    expect(html).toContain('name="title"');
    expect(html).toContain('name="description"');
    expect(html).toContain('name="event_date"');
    expect(html).toMatch(/name="id"[^>]*value="[0-9a-f-]{36}"/);
  });
});
