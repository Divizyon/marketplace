import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveDraftState } from "./types";
import { useDraftAutosave } from "./useDraftAutosave";

const ID = "00000000-0000-4000-8000-000000000015";
const V1 = "2026-12-06T10:00:00+00:00";
const V2 = "2026-12-06T10:01:00+00:00";
const saved = { success: true, product: { id: ID, updated_at: V2 } };

function setup(automatic = true, updatedAt = V1) {
  const save = vi.fn<(_prev: SaveDraftState, data: FormData) => Promise<SaveDraftState>>();
  save.mockResolvedValue(saved);
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  const form = document.createElement("form");
  for (const [name, value] of Object.entries({ product_id: ID, updated_at: updatedAt, name: "" })) {
    const input = document.createElement("input");
    input.name = name;
    input.value = value;
    form.append(input);
  }
  const { result, unmount, rerender } = renderHook(
    ({ saveBlocked }) => useDraftAutosave({ automatic, save, saveBlocked }),
    { initialProps: { saveBlocked: false } },
  );
  result.current.formRef.current = form;
  return {
    result,
    save,
    online,
    unmount,
    setSaveBlocked: (saveBlocked: boolean) => act(async () => rerender({ saveBlocked })),
    edit(value: string) {
      form.querySelector<HTMLInputElement>('[name="name"]')!.value = value;
      act(() => result.current.markEdited());
    },
    submit: () => act(async () => result.current.submit()),
    reconnect: () => act(async () => window.dispatchEvent(new Event("online"))),
    advance: (time: number) => act(async () => vi.advanceTimersByTimeAsync(time)),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useDraftAutosave", () => {
  it("son düzenlemeden üç saniye sonra güncel değerleri bir kez kaydeder", async () => {
    const { edit, advance, save, result } = setup();
    edit("İlk değer");
    await advance(2000);
    edit("Son değer");
    await advance(2999);
    expect(save).not.toHaveBeenCalled();

    await advance(1);
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][1].get("name")).toBe("Son değer");
    expect(result.current.dirty).toBe(false);
  });

  it("otomatik kayıt kapalıyken elle kayıt zamanlayıcıyı beklemez", async () => {
    const { edit, advance, save, submit } = setup(false);
    edit("Elle kaydedilecek değer");
    await advance(6000);
    expect(save).not.toHaveBeenCalled();

    await submit();
    expect(save).toHaveBeenCalledOnce();
  });

  it("elle kayıt bekleyen otomatik kaydı iptal eder", async () => {
    const { edit, advance, save, submit } = setup();
    edit("Değişiklik");
    await advance(2500);
    await submit();
    await advance(6000);
    expect(save).toHaveBeenCalledOnce();
  });

  it("geri yüklenen sürümü kullanıcı elle kaydedene kadar otomatik yazmaz", async () => {
    const { result, edit, advance, save, submit } = setup(true);
    act(() => result.current.reset_draft({ id: ID, updated_at: V2 }, true));
    edit("Cihazdan gelen değer");
    await advance(6000);
    expect(save).not.toHaveBeenCalled();

    await submit();
    expect(save.mock.calls[0][1].get("updated_at")).toBe(V2);
  });

  it.each([true, false])(
    "oturum sona erince sıradaki kayıtları durdurur (%s)",
    async (automatic) => {
      const { edit, advance, reconnect, result, save, submit } = setup(automatic);
      const first = Promise.withResolvers<SaveDraftState>();
      save.mockReturnValueOnce(first.promise);
      edit("İlk değer");
      if (automatic) await advance(3000);
      else await submit();
      edit("Bekleyen düzenleme");
      await submit();
      await act(async () =>
        first.resolve({
          kind: "session_expired",
          error: "Oturumunuz sona erdi, değişiklikleriniz kaydedilemedi",
        }),
      );

      edit("Formdaki son değer");
      await reconnect();
      await advance(6000);
      expect(save).toHaveBeenCalledOnce();
      expect(result.current.dirty).toBe(true);
      expect(result.current.state.success).toBeUndefined();
      expect(result.current.retryAvailable).toBe(false);
    },
  );

  it("uçuşta gelen düzenlemeleri birleştirir ve sonraki kayıtta dönen sürümü kullanır", async () => {
    const { edit, advance, save, submit, result } = setup();
    const first = Promise.withResolvers<SaveDraftState>();
    save.mockReturnValueOnce(first.promise);
    edit("İlk değer");
    await advance(3000);
    expect(result.current.pending).toBe(true);

    edit("Ara değer");
    await submit();
    edit("Son değer");
    await advance(6000);
    expect(save).toHaveBeenCalledOnce();
    expect(result.current.dirty).toBe(true);

    await act(async () => first.resolve(saved));
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[0][1].get("updated_at")).toBe(V1);
    expect(save.mock.calls[1][1].get("updated_at")).toBe(V2);
    expect(save.mock.calls[1][1].get("name")).toBe("Son değer");
    expect(result.current.dirty).toBe(false);
  });

  it("çevrimdışıyken başarı göstermez ve bağlantı gelince bir kez dener", async () => {
    const { edit, advance, online, reconnect, result, save } = setup();
    online.mockReturnValue(false);
    edit("Yerelde bekleyen değer");
    await advance(3000);
    expect(save).not.toHaveBeenCalled();
    expect(result.current.state.success).toBeUndefined();
    expect(result.current.retryAvailable).toBe(true);
    expect(result.current.dirty).toBe(true);

    online.mockReturnValue(true);
    await reconnect();
    await reconnect();
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][1].get("name")).toBe("Yerelde bekleyen değer");
    expect(result.current.state.success).toBe(true);
  });

  it("görsel yüklemesi varken bağlantı dönse bile kaydetmez ve yükleme bitince bir kez dener", async () => {
    const { edit, online, reconnect, result, save, setSaveBlocked, submit } = setup(false);
    online.mockReturnValue(false);
    edit("Bekleyen taslak");
    await submit();
    expect(result.current.retryAvailable).toBe(true);
    await setSaveBlocked(true);

    online.mockReturnValue(true);
    await reconnect();
    await act(async () => result.current.retry());
    expect(save).not.toHaveBeenCalled();

    await setSaveBlocked(false);
    await reconnect();
    expect(save).toHaveBeenCalledOnce();
    expect(result.current.state.success).toBe(true);
  });

  it("yükleme sırasında süresi dolan otomatik kaydı kilit kalkınca son değerlerle bir kez yapar", async () => {
    const { edit, advance, save, setSaveBlocked, result } = setup();
    edit("İlk değer");
    await setSaveBlocked(true);
    await advance(3000);
    expect(save).not.toHaveBeenCalled();
    expect(result.current.dirty).toBe(true);

    edit("Son değer");
    await setSaveBlocked(false);
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][1].get("name")).toBe("Son değer");
    await advance(6000);
    expect(save).toHaveBeenCalledOnce();
  });

  it.each([true, false])(
    "sürüm seçimi bekleyen otomatik kaydı temizler, kilit kalkınca üzerine yazmaz (%s)",
    async (local) => {
      const { edit, advance, save, setSaveBlocked, result } = setup();
      edit("Eski düzenleme");
      await setSaveBlocked(true);
      await advance(3000);
      act(() => result.current.reset_draft({ id: ID, updated_at: V2 }, local));
      await setSaveBlocked(false);
      await advance(6000);
      expect(save).not.toHaveBeenCalled();
    },
  );

  it("kilit sırasında elle kayıt isteği otomatik kayıttan önce gelir", async () => {
    const { edit, advance, save, setSaveBlocked, submit } = setup();
    save.mockResolvedValue({ fieldErrors: { slug: "Geçersiz değer" } });
    edit("Bekleyen değer");
    await setSaveBlocked(true);
    await submit();
    await advance(3000);
    await setSaveBlocked(false);
    expect(save).toHaveBeenCalledOnce();
  });

  it("ağ isteği ve otomatik tekrar başarısızsa bir sonraki online olayı yeni istek başlatmaz", async () => {
    const { edit, advance, reconnect, result, save } = setup();
    save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    edit("Bekleyen değişiklik");
    await advance(3000);
    await reconnect();
    await reconnect();

    expect(save).toHaveBeenCalledTimes(2);
    expect(result.current.retryAvailable).toBe(true);
    expect(result.current.state.success).toBeUndefined();
    await act(async () => result.current.retry());
    expect(save).toHaveBeenCalledTimes(3);
    expect(result.current.state.success).toBe(true);
  });

  it("yanıtı kaybolan ilk kaydı aynı verilerle dener ve daha yeni düzenlemeyi kaydedilmemiş tutar", async () => {
    const { edit, reconnect, result, save, submit } = setup(false, "");
    save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    edit("İlk gönderilen değer");
    await submit();
    edit("Bağlantı kesikken girilen değer");

    await reconnect();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][1].get("product_id")).toBe(ID);
    expect(save.mock.calls[1][1].get("name")).toBe("İlk gönderilen değer");
    expect(result.current.dirty).toBe(true);

    await submit();
    expect(save.mock.calls[2][1].get("updated_at")).toBe(V2);
    expect(save.mock.calls[2][1].get("name")).toBe("Bağlantı kesikken girilen değer");
  });

  it("yanıtı kaybolan ilk kayıttan sonra elle kayıt son değerleri dönen sürümle yazar", async () => {
    const { edit, result, save, submit } = setup(false, "");
    save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    edit("İlk gönderilen değer");
    await submit();
    edit("Son değer");

    await submit();
    expect(save).toHaveBeenCalledTimes(3);
    expect(save.mock.calls[1][1].get("name")).toBe("İlk gönderilen değer");
    expect(save.mock.calls[1][1].get("updated_at")).toBe("");
    expect(save.mock.calls[2][1].get("name")).toBe("Son değer");
    expect(save.mock.calls[2][1].get("updated_at")).toBe(V2);
    expect(result.current.dirty).toBe(false);
  });

  it.each(["slug", "technologies"] as const)(
    "%s alan hatasını arka planda göstermez ve aynı veriyi kendiliğinden tekrar göndermez",
    async (field) => {
      const { edit, advance, reconnect, result, save, submit } = setup();
      const errors = { fieldErrors: { [field]: "Geçersiz değer" } };
      save.mockResolvedValue(errors);
      edit("Geçersiz değer");
      await advance(3000);
      await reconnect();
      await advance(6000);
      expect(save).toHaveBeenCalledOnce();
      expect(result.current.state.fieldErrors).toBeUndefined();
      expect(result.current.retryAvailable).toBe(false);
      expect(result.current.dirty).toBe(true);

      await submit();
      expect(result.current.state.fieldErrors).toEqual(errors.fieldErrors);
    },
  );

  describe("ağ hatasından sonra alan hataları", () => {
    const errors = {
      fieldErrors: { slug: "Bu sayfa adresi kullanılıyor", technologies: "Çok fazla" },
    };

    it.each(["slug", "technologies"] as const)(
      "elle kayıt ağ hatası verirse 'Tekrar dene' sonrası %s hatası görünür",
      async (field) => {
        const { edit, result, save, submit } = setup(false);
        save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        save.mockResolvedValueOnce({ fieldErrors: { [field]: errors.fieldErrors[field] } });
        edit("Geçersiz değer");
        await submit();
        expect(result.current.retryAvailable).toBe(true);
        expect(result.current.state.fieldErrors).toBeUndefined();

        await act(async () => result.current.retry());
        expect(save).toHaveBeenCalledTimes(2);
        expect(result.current.state.fieldErrors).toEqual({ [field]: errors.fieldErrors[field] });
      },
    );

    it("elle başlayan kayıt bağlantı dönünce otomatik yinelenirse de alan hataları görünür", async () => {
      const { edit, reconnect, result, save, submit } = setup(false);
      save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      save.mockResolvedValueOnce({ fieldErrors: { slug: errors.fieldErrors.slug } });
      edit("Geçersiz değer");
      await submit();
      await reconnect();

      expect(save).toHaveBeenCalledTimes(2);
      expect(result.current.state.fieldErrors).toEqual({ slug: errors.fieldErrors.slug });
    });

    it("arka plan kaydı ağ hatasından sonra yinelenirse alan hatası yine gizli kalır", async () => {
      const { edit, advance, reconnect, result, save } = setup();
      save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      save.mockResolvedValueOnce({ fieldErrors: { slug: errors.fieldErrors.slug } });
      edit("Geçersiz değer");
      await advance(3000);
      await reconnect();

      expect(save).toHaveBeenCalledTimes(2);
      expect(result.current.state.fieldErrors).toBeUndefined();
    });
  });

  it("sürüm çakışmasından sonra yeni düzenlemeler ve online olayı kayıt başlatmaz", async () => {
    const { edit, advance, reconnect, result, save, submit } = setup();
    const first = Promise.withResolvers<SaveDraftState>();
    save.mockReturnValueOnce(first.promise);
    edit("Eski sürüm");
    await advance(3000);
    edit("İstek sırasındaki değişiklik");
    await act(async () =>
      first.resolve({ error: "Bu ürün başka bir yerde daha yeni kaydedilmiş." }),
    );
    edit("Sonraki değişiklik");
    await reconnect();
    await advance(6000);
    expect(save).toHaveBeenCalledOnce();
    expect(result.current.retryAvailable).toBe(false);

    await submit();
    expect(save).toHaveBeenCalledTimes(2);
    edit("Elle kayıttan sonraki değişiklik");
    await advance(3000);
    expect(save).toHaveBeenCalledTimes(3);
  });

  it("yeni üründe ad yokken otomatik kayıt yapmaz, ad yazılınca kaydeder", async () => {
    const { edit, advance, save, result } = setup(true, "");
    edit("");
    await advance(3000);
    edit("   ");
    await advance(3000);
    expect(save).not.toHaveBeenCalled();
    expect(result.current.dirty).toBe(true);

    edit("Ürün adı");
    await advance(3000);
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][1].get("name")).toBe("Ürün adı");
  });

  it("yeni üründe ad yokken elle kayıt yine taslak oluşturur (AC-1.1.1-05)", async () => {
    const { edit, submit, save } = setup(true, "");
    edit("");
    await submit();
    expect(save).toHaveBeenCalledOnce();
  });

  it("kayıtlı taslakta ad silinse de otomatik kayıt çalışır", async () => {
    const { edit, advance, save } = setup(true, V1);
    edit("");
    await advance(3000);
    expect(save).toHaveBeenCalledOnce();
  });

  it("form kapandığında bekleyen zamanlayıcıyı iptal eder", async () => {
    const { edit, unmount, advance, save } = setup();
    edit("Bekleyen değişiklik");
    unmount();
    await advance(3000);
    expect(save).not.toHaveBeenCalled();
  });
});
