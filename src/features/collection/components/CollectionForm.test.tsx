import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  create_collection: vi.fn(),
  update_collection: vi.fn(),
  check_same_title: vi.fn(),
}));
vi.mock("../actions", () => actions);
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
vi.mock("../cover-actions", () => ({ remove_collection_cover: vi.fn() }));
// Kırpma arayüzü tarayıcıda görsel yükler; testte hemen geçerli bir 16:9 alan bildirir.
vi.mock("@/shared/images/ImageCropSelector", async () => {
  const { useEffect, useRef } = await import("react");
  return {
    ImageCropSelector: ({
      onChange,
    }: {
      onChange: (area: object, size: { width: number; height: number }) => void;
    }) => {
      const reported = useRef(false);
      useEffect(() => {
        if (reported.current) return;
        reported.current = true;
        onChange({ x: 0, y: 0, width: 1600, height: 900 }, { width: 1600, height: 900 });
      });
      return <div data-testid="cropper" />;
    },
  };
});

import { COLLECTION_NETWORK_ERROR, COLLECTION_SAVED, COLLECTION_STALE_ERROR } from "../types";
import { SAME_TITLE_WARNING } from "../warnings";
import type { SendCollectionCover } from "./CollectionCoverField";
import { CollectionForm, TITLE_CHECK_DELAY_MS } from "./CollectionForm";

const ID = "00000000-0000-4000-8000-0000000000aa";
const KEY = "1a2b3c4d-0000-4000-8000-000000000000";
const PERIOD = "00000000-0000-4000-8000-0000000000b1";
const OPTIONS = {
  sprints: [{ value: "4", label: "Sprint 4" }],
  periods: [{ value: PERIOD, label: "2026 Güz" }],
};
const INITIAL = {
  title: "Sağlık",
  description: "",
  story_markdown: "",
  color_theme: "",
  area: "",
  kind: "theme",
  sprint_id: "",
  period_id: "",
};

const render_create = () => render(<CollectionForm mode="create" form_key={KEY} {...OPTIONS} />);
const render_edit = (initial = INITIAL) =>
  render(
    <CollectionForm
      mode="edit"
      collection_id={ID}
      updated_at="v1"
      initial_values={initial}
      {...OPTIONS}
    />,
  );
const title = () => screen.getByRole<HTMLInputElement>("textbox", { name: /^Başlık/ });
const type_title = (value: string) => fireEvent.change(title(), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const sent = (mock: ReturnType<typeof vi.fn>, call = 0) =>
  Object.fromEntries(mock.mock.calls[call][1] as FormData);

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom onay penceresi açamaz; önceki testin geçmiş girdisi popstate üretebilir.
  vi.spyOn(window, "confirm").mockReturnValue(true);
  actions.create_collection.mockResolvedValue({});
  actions.check_same_title.mockResolvedValue(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("CollectionForm · oluşturma (AC-8.1.1-01)", () => {
  it("eksik alanda göndermez, hatayı gösterir ve ilk hatalı alana odaklanır", () => {
    render_create();
    click("Koleksiyon oluştur");
    expect(screen.getByText("Başlık gir.")).toBeInTheDocument();
    expect(screen.getByText("Koleksiyon türünü seç.")).toBeInTheDocument();
    expect(title()).toHaveFocus();
    expect(actions.create_collection).not.toHaveBeenCalled();
  });

  it("dört türü sunar; sprint ve dönem alanı yalnız kendi türünde çıkar", () => {
    render_create();
    expect(
      within(screen.getByRole("radiogroup", { name: /^Tür/ })).getAllByRole("radio"),
    ).toHaveLength(4);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Sprint" }));
    expect(screen.getByRole("combobox", { name: /Sprint/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Dönem" }));
    expect(screen.getByRole("combobox", { name: /Dönem/ })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /Sprint/ })).not.toBeInTheDocument();
  });

  it("girilenleri form anahtarıyla gönderir; hatada alanlar ekranda kalır (AC-8.1.1-04)", async () => {
    actions.create_collection.mockResolvedValue({ error: "Koleksiyon kaydedilemedi." });
    render_create();
    type_title("Güz dönemi");
    fireEvent.click(screen.getByRole("radio", { name: "Dönem" }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: PERIOD } });
    click("Koleksiyon oluştur");
    expect(await screen.findByText("Koleksiyon kaydedilemedi.")).toBeInTheDocument();
    expect(sent(actions.create_collection)).toMatchObject({
      key: KEY,
      title: "Güz dönemi",
      kind: "period",
      period_id: PERIOD,
    });
    expect(title()).toHaveValue("Güz dönemi");
    expect(screen.getByRole("radio", { name: "Dönem" })).toBeChecked();
    expect(screen.getByRole("combobox")).toHaveValue(PERIOD);
  });

  it("çevrimdışıyken istek göndermez, girilenleri korur", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render_create();
    type_title("Sağlık");
    fireEvent.click(screen.getByRole("radio", { name: "Tema" }));
    click("Koleksiyon oluştur");
    expect(await screen.findByText(COLLECTION_NETWORK_ERROR)).toBeInTheDocument();
    expect(actions.create_collection).not.toHaveBeenCalled();
    expect(title()).toHaveValue("Sağlık");
  });
});

describe("CollectionForm · aynı başlık (AC-8.1.1-04)", () => {
  it("yazmaya ara verince uyarır, başlık değişince uyarı kalkar, kayıt engellenmez", async () => {
    vi.useFakeTimers();
    actions.check_same_title.mockResolvedValue(true);
    render_create();
    type_title("Sağ");
    type_title("Sağlık");
    await act(() => vi.advanceTimersByTimeAsync(TITLE_CHECK_DELAY_MS));
    expect(actions.check_same_title).toHaveBeenCalledExactlyOnceWith("Sağlık", null);
    expect(screen.getByText(SAME_TITLE_WARNING)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Koleksiyon oluştur" })).toBeEnabled();
    type_title("Sağlık 2");
    expect(screen.queryByText(SAME_TITLE_WARNING)).not.toBeInTheDocument();
  });

  it("geç gelen eski yanıt yeni başlığa uyarı göstermez", async () => {
    vi.useFakeTimers();
    let answer: (same: boolean) => void = () => {};
    actions.check_same_title.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (answer = resolve)),
    );
    render_create();
    type_title("Sağlık");
    await act(() => vi.advanceTimersByTimeAsync(TITLE_CHECK_DELAY_MS));
    type_title("Eğitim");
    await act(async () => answer(true));
    expect(screen.queryByText(SAME_TITLE_WARNING)).not.toBeInTheDocument();
  });
});

describe("CollectionForm · düzenleme", () => {
  it("tür seçimi yoktur; değişiklik yokken kaydet kapalıdır", () => {
    render_edit();
    expect(screen.queryByRole("radiogroup", { name: /^Tür/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kaydet" })).toBeDisabled();
  });

  it("kaydeder ve sonraki kayıtta yeni sürümü gönderir", async () => {
    actions.update_collection.mockImplementation(async (_prev, fd: FormData) => ({
      success: true,
      values: { ...INITIAL, title: String(fd.get("title")) },
      updated_at: "v2",
    }));
    render_edit();
    type_title("Sağlık 2");
    click("Kaydet");
    expect(await screen.findByText(COLLECTION_SAVED)).toBeInTheDocument();
    expect(sent(actions.update_collection)).toMatchObject({ key: ID, updated_at: "v1" });

    type_title("Sağlık 3");
    expect(screen.queryByText(COLLECTION_SAVED)).not.toBeInTheDocument();
    click("Kaydet");
    await waitFor(() => expect(actions.update_collection).toHaveBeenCalledTimes(2));
    expect(sent(actions.update_collection, 1)).toMatchObject({ updated_at: "v2" });
  });

  it("araya kayıt girdiyse güncel hali yüklemeyi önerir, girilen ekranda kalır", async () => {
    actions.update_collection.mockResolvedValue({ stale: true, error: COLLECTION_STALE_ERROR });
    render_edit();
    type_title("Sağlık 2");
    click("Kaydet");
    expect(await screen.findByRole("button", { name: "Güncel hali yükle" })).toBeInTheDocument();
    expect(title()).toHaveValue("Sağlık 2");
  });

  it("Vazgeç kayıtlı değerlere döner", () => {
    render_edit();
    type_title("ab");
    click("Kaydet");
    expect(screen.getByText(/en az 3 karakter/)).toBeInTheDocument();
    click("Vazgeç");
    expect(title()).toHaveValue("Sağlık");
    expect(screen.queryByText(/en az 3 karakter/)).not.toBeInTheDocument();
  });

  it("kaydedilmemiş değişiklikte sayfadan çıkış uyarısı açıktır (AC-8.1.1-04)", () => {
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    render_edit();
    expect(leave()).toBe(false);
    type_title("Sağlık 2");
    expect(leave()).toBe(true);
  });

  it("kayıtlı sprint listede yoksa seçim boş görünmez", () => {
    render_edit({ ...INITIAL, kind: "sprint", sprint_id: "2" });
    expect(screen.getByRole("combobox")).toHaveDisplayValue(/artık listede yok/);
  });
});

describe("CollectionForm · alan (T-137)", () => {
  const area = (name: string) => screen.getByRole("radio", { name });

  it("varsayılan Yok; seçilen alan formla gönderilir, kayıtlı alan seçili gelir", async () => {
    actions.update_collection.mockResolvedValue({});
    const { unmount } = render_edit();
    expect(area("Yok")).toBeChecked();
    fireEvent.click(area("Animasyon"));
    await act(async () => click("Kaydet"));
    expect(sent(actions.update_collection).area).toBe("animasyon");
    unmount();

    render_edit({ ...INITIAL, area: "yeni_medya" });
    expect(area("Yeni Medya")).toBeChecked();
  });
});

describe("CollectionForm · renk teması (AC-8.1.1-01)", () => {
  const theme = (name: string) => screen.getByRole("radio", { name });

  it("seçilmezse boş gider; seçilen tema formla gönderilir", async () => {
    actions.update_collection.mockResolvedValue({});
    render_edit();
    expect(theme("Ziyaretçinin teması")).toBeChecked();
    fireEvent.click(theme("Koyu"));
    expect(theme("Koyu")).toBeChecked();
    await act(async () => click("Kaydet"));
    expect(sent(actions.update_collection).color_theme).toBe("dark");
  });

  it("kayıtlı tema seçili gelir; Vazgeç geri alır", () => {
    render_edit({ ...INITIAL, color_theme: "light" });
    expect(theme("Açık")).toBeChecked();
    fireEvent.click(theme("Ziyaretçinin teması"));
    click("Vazgeç");
    expect(theme("Açık")).toBeChecked();
  });
});

describe("CollectionForm · hikâye (AC-8.1.3-01)", () => {
  const story = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: /^Hikâye/ });

  it("sınırı yazar, fazlasını keser ve formla gönderir", async () => {
    actions.update_collection.mockResolvedValue({});
    render_edit();
    fireEvent.change(story(), { target: { value: "a".repeat(1600) } });
    expect(screen.getByText("1500/1500")).toBeInTheDocument();
    await act(async () => click("Kaydet"));
    expect(sent(actions.update_collection).story_markdown).toHaveLength(1500);
  });

  it("önizleme Markdown'ı gösterir, HTML ve betiği göstermez, metni korur", () => {
    const source =
      "# Neden?\n\n**Kalın**\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) [site](https://example.com)";
    render_edit({ ...INITIAL, story_markdown: source });
    click("Önizle");
    const preview = screen.getByTestId("story-preview");
    expect(preview.querySelector("strong")).toHaveTextContent("Kalın");
    expect(preview.querySelector("script")).toBeNull();
    expect([...preview.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "https://example.com",
    ]);
    click("Düzenlemeye dön");
    expect(story()).toHaveValue(source);
  });
});

describe("CollectionForm · oluştururken kapak (AC-8.1.1-01)", () => {
  const CREATED = { id: ID, updated_at: "v1", href: `/review/collections/${ID}` };
  const sender = (ok: boolean) =>
    vi.fn<SendCollectionCover>(() => ({
      promise: Promise.resolve(
        ok
          ? {
              ok: true as const,
              image: { path: `${ID}/k.jpg`, url: null },
              updated_at: "v2",
            }
          : { ok: false as const, error: "Olmadı." },
      ),
      abort: () => {},
    }));

  const push = vi.fn<(href: string) => void>();

  function fill_and_choose(send: SendCollectionCover) {
    push.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:onizleme");
    URL.revokeObjectURL = vi.fn();
    render(
      <CollectionForm
        mode="create"
        form_key={KEY}
        send_cover={send}
        navigate={push}
        {...OPTIONS}
      />,
    );
    type_title("Sağlık");
    fireEvent.click(screen.getByRole("radio", { name: "Tema" }));
    const file = new File(["görsel"], "kapak.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Kapak: dosya seç"), { target: { files: [file] } });
    return file;
  }

  it("koleksiyon oluşunca kapağı onun sürümüyle yükler, sonra düzenleme ekranına gider", async () => {
    actions.create_collection.mockResolvedValue({ created: CREATED });
    const send = sender(true);
    const file = fill_and_choose(send);
    await act(async () => click("Koleksiyon oluştur"));
    expect(sent(actions.create_collection).with_cover).toBe("1");
    await waitFor(() => expect(push).toHaveBeenCalledWith(CREATED.href));
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][0]).toMatchObject({
      collection_id: ID,
      version: "v1",
      file,
      crop: { x: 0, y: 0, width: 1600, height: 900 },
    });
  });

  it("düzenleme ekranına giderken sayfadan çıkış uyarısı kapalıdır; yoksa tarayıcı gezinmeyi bekletir", async () => {
    actions.create_collection.mockResolvedValue({ created: CREATED });
    fill_and_choose(sender(true));
    let blocked: boolean | null = null;
    push.mockImplementation(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      blocked = event.defaultPrevented;
    });
    await act(async () => click("Koleksiyon oluştur"));
    await waitFor(() => expect(push).toHaveBeenCalledWith(CREATED.href));
    expect(blocked).toBe(false);
  });

  it("kapak yüklenemezse koleksiyon yine açılır, düzenleme ekranında uyarı çıkar", async () => {
    actions.create_collection.mockResolvedValue({
      created: { ...CREATED, href: `${CREATED.href}?same_title=1` },
    });
    fill_and_choose(sender(false));
    await act(async () => click("Koleksiyon oluştur"));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(`${CREATED.href}?same_title=1&cover_failed=1`),
    );
  });

  it("kapak seçilmezse kapak alanı gönderilmez", async () => {
    render_create();
    type_title("Sağlık");
    fireEvent.click(screen.getByRole("radio", { name: "Tema" }));
    await act(async () => click("Koleksiyon oluştur"));
    expect(sent(actions.create_collection)).not.toHaveProperty("with_cover");
  });

  it("kapak yalnız oluştururken bu formdadır; düzenlemede kendi bölümündedir", () => {
    render_edit();
    expect(screen.queryByLabelText("Kapak: dosya seç")).not.toBeInTheDocument();
  });
});
