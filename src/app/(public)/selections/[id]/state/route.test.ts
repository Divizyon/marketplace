// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake_db } from "@/features/selection/__fixtures__/db";
import { SELECTION_ID, VERSION } from "@/features/selection/__fixtures__/selection";

const { db } = vi.hoisted(() => ({ db: { current: null as unknown } }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.current }));
vi.mock("@/shared/product-images/signed-urls", () => ({ signStorageKeys: async () => new Map() }));

import { GET } from "./route";

const fake = fake_db();
const viewer_row = (version: string) => ({
  selection_id: SELECTION_ID,
  title: "Demo Day",
  event_date: "2026-12-14",
  phase: "not_started",
  current_product: null,
  products: [],
  remaining_count: 3,
  version,
});

beforeEach(() => {
  fake.reset();
  db.current = fake.client;
});

describe("GET /selections/[id]/state", () => {
  it("200 (found) yanıtında CDN önbellek başlığı ve ETag döner", async () => {
    fake.rows("get_selection_viewer", [viewer_row(VERSION)]);
    const res = await GET(new Request(`http://localhost/selections/${SELECTION_ID}/state`), {
      params: Promise.resolve({ id: SELECTION_ID }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=2, stale-while-revalidate=2");
    expect(res.headers.get("ETag")).toBe(`"${VERSION}"`);
  });

  it("If-None-Match eşleştiğinde 304 yanıtında CDN önbellek başlığı ve ETag döner", async () => {
    fake.rows("get_selection_viewer", [viewer_row(VERSION)]);
    const res = await GET(
      new Request(`http://localhost/selections/${SELECTION_ID}/state`, {
        headers: { "If-None-Match": `"${VERSION}"` },
      }),
      { params: Promise.resolve({ id: SELECTION_ID }) },
    );
    expect(res.status).toBe(304);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=2, stale-while-revalidate=2");
    expect(res.headers.get("ETag")).toBe(`"${VERSION}"`);
  });

  it("okuma hatasında 503 yanıtında no-store döner", async () => {
    fake.set("get_selection_viewer", { data: null, error: { message: "boom" } });
    const res = await GET(new Request(`http://localhost/selections/${SELECTION_ID}/state`), {
      params: Promise.resolve({ id: SELECTION_ID }),
    });
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
