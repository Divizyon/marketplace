import { beforeEach, describe, expect, it, vi } from "vitest";
import type { createClient } from "@/lib/supabase/server";
import {
  saveProductRevision,
  setProductMaturity,
  submitProductRevision,
  withdrawProductRevision,
} from "./revision-rpc";

vi.mock("server-only", () => ({}));

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
const V1 = "2026-12-05T10:00:00.000000+00:00";
const V2 = "2026-12-05T10:05:00.000000+00:00";

const rpc = vi.fn();
const schema = vi.fn(() => ({ rpc }));
const supabase = { schema } as unknown as Awaited<ReturnType<typeof createClient>>;

const RPC_ERROR = { code: "42501", message: "permission denied", details: "", hint: "" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("saveProductRevision", () => {
  it("marketplace şemasında argümanları üretilen imzayla gönderir", async () => {
    rpc.mockResolvedValue({ data: [{ revision_id: REVISION_ID, updated_at: V2 }], error: null });
    const result = await saveProductRevision(supabase, PRODUCT_ID, V1, { name: "Yeni Ad" });

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("save_product_revision", {
      p_product_id: PRODUCT_ID,
      p_revision_updated_at: V1,
      p_changes: { name: "Yeni Ad" },
    });
    expect(result).toEqual({ ok: true, data: { id: REVISION_ID, updated_at: V2 } });
  });

  it("açık revizyon yoksa sürüm null gider", async () => {
    rpc.mockResolvedValue({ data: [{ revision_id: REVISION_ID, updated_at: V1 }], error: null });
    await saveProductRevision(supabase, PRODUCT_ID, null, {});
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_revision_updated_at: null, p_changes: {} });
  });

  it.each([[[]], [null]])("boş sonuç (%j) çakışmadır", async (data) => {
    rpc.mockResolvedValue({ data, error: null });
    await expect(saveProductRevision(supabase, PRODUCT_ID, V1, {})).resolves.toEqual({
      ok: false,
      kind: "conflict",
    });
  });

  it("hata rpc türüyle döner", async () => {
    rpc.mockResolvedValue({ data: null, error: RPC_ERROR });
    await expect(saveProductRevision(supabase, PRODUCT_ID, V1, {})).resolves.toEqual({
      ok: false,
      kind: "rpc",
      error: RPC_ERROR,
    });
  });
});

describe("submitProductRevision", () => {
  it("revizyon id ve sürümüyle çağırır, yeni sürümü döner", async () => {
    rpc.mockResolvedValue({ data: V2, error: null });
    const result = await submitProductRevision(supabase, { id: REVISION_ID, updated_at: V1 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("submit_product_revision", {
      p_revision_id: REVISION_ID,
      p_updated_at: V1,
    });
    expect(result).toEqual({ ok: true, data: { id: REVISION_ID, updated_at: V2 } });
  });

  it("null çakışmadır, hata rpc", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(
      submitProductRevision(supabase, { id: REVISION_ID, updated_at: V1 }),
    ).resolves.toEqual({ ok: false, kind: "conflict" });

    rpc.mockResolvedValueOnce({ data: null, error: RPC_ERROR });
    const failed = await submitProductRevision(supabase, { id: REVISION_ID, updated_at: V1 });
    expect(failed).toMatchObject({ ok: false, kind: "rpc" });
  });
});

describe("withdrawProductRevision", () => {
  it("true başarıdır", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(withdrawProductRevision(supabase, REVISION_ID)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("withdraw_product_revision", {
      p_revision_id: REVISION_ID,
    });
  });

  it.each([false, null])("%s çakışmadır (aynı anda karar verildi)", async (data) => {
    rpc.mockResolvedValue({ data, error: null });
    await expect(withdrawProductRevision(supabase, REVISION_ID)).resolves.toEqual({
      ok: false,
      kind: "conflict",
    });
  });

  it("hata rpc türüyle döner", async () => {
    rpc.mockResolvedValue({ data: null, error: RPC_ERROR });
    const result = await withdrawProductRevision(supabase, REVISION_ID);
    expect(result).toMatchObject({ ok: false, kind: "rpc" });
  });
});

describe("setProductMaturity", () => {
  it("ürün, seviye kodu ve ürünün sürümüyle çağırır (Ö-2), yeni sürümü döner", async () => {
    rpc.mockResolvedValue({ data: V2, error: null });
    await expect(setProductMaturity(supabase, PRODUCT_ID, "beta", V1)).resolves.toEqual({
      ok: true,
      data: V2,
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_product_maturity", {
      p_product_id: PRODUCT_ID,
      p_maturity: "beta",
      p_updated_at: V1,
    });
  });

  it("null seviye (kaldırma) olduğu gibi gider", async () => {
    rpc.mockResolvedValue({ data: V2, error: null });
    await setProductMaturity(supabase, PRODUCT_ID, null, V1);
    expect(rpc).toHaveBeenCalledWith("set_product_maturity", {
      p_product_id: PRODUCT_ID,
      p_maturity: null,
      p_updated_at: V1,
    });
  });

  it("null (sürüm koşulu tutmadı) çakışmadır, hata rpc", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(setProductMaturity(supabase, PRODUCT_ID, "beta", V1)).resolves.toEqual({
      ok: false,
      kind: "conflict",
    });
    rpc.mockResolvedValueOnce({ data: null, error: RPC_ERROR });
    const failed = await setProductMaturity(supabase, PRODUCT_ID, "beta", V1);
    expect(failed).toMatchObject({ ok: false, kind: "rpc" });
  });
});
