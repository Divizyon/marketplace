import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SendCollectionCover } from "./CollectionCoverField";

const { remove_collection_cover } = vi.hoisted(() => ({ remove_collection_cover: vi.fn() }));
vi.mock("../cover-actions", () => ({ remove_collection_cover }));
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

import { CollectionCoverField } from "./CollectionCoverField";

const ID = "00000000-0000-4000-8000-0000000000aa";
const COVER = { path: `${ID}/eski.jpg`, url: "https://ornek.test/eski.jpg" };

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => "blob:onizleme");
  URL.revokeObjectURL = vi.fn();
});
beforeEach(() => remove_collection_cover.mockReset());

function choose(type = "image/jpeg") {
  const file = new File(["görsel"], "kapak.jpg", { type });
  fireEvent.change(screen.getByLabelText(/Kapak: /), { target: { files: [file] } });
  return file;
}

describe("CollectionCoverField (AC-8.1.1-01)", () => {
  it("kaldırınca yeni sürümü alır; sonraki yükleme bu sürümle gider", async () => {
    remove_collection_cover.mockResolvedValue({ ok: true, updated_at: "v2" });
    const send = vi.fn<SendCollectionCover>(() => ({
      promise: Promise.resolve({
        ok: true as const,
        image: { path: `${ID}/yeni.jpg`, url: "https://ornek.test/yeni.jpg" },
        updated_at: "v3",
      }),
      abort: () => {},
    }));
    render(
      <CollectionCoverField collection_id={ID} updated_at="v1" initial_cover={COVER} send={send} />,
    );
    expect(screen.getByAltText("Kapak önizlemesi")).toHaveAttribute("src", COVER.url);

    fireEvent.click(screen.getByRole("button", { name: "Kapağı kaldır" }));
    await waitFor(() => expect(screen.queryByAltText("Kapak önizlemesi")).toBeNull());
    expect(remove_collection_cover).toHaveBeenCalledWith(ID, "v1");

    const file = choose();
    fireEvent.click(await screen.findByRole("button", { name: "Bu kapağı kullan" }));
    expect(await screen.findByAltText("Kapak önizlemesi")).toHaveAttribute(
      "src",
      "https://ornek.test/yeni.jpg",
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        collection_id: ID,
        version: "v2",
        file,
        crop: { x: 0, y: 0, width: 1600, height: 900 },
      }),
    );
  });

  it("desteklenmeyen dosyayı göndermeden reddeder", () => {
    const send = vi.fn<SendCollectionCover>();
    render(
      <CollectionCoverField collection_id={ID} updated_at="v1" initial_cover={null} send={send} />,
    );
    choose("image/gif");
    expect(screen.getByRole("alert")).toHaveTextContent("Yalnızca JPEG, PNG ve WebP");
    expect(screen.queryByTestId("cropper")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("yükleme hatasında seçim durur, tekrar denenebilir", async () => {
    const send = vi.fn<SendCollectionCover>(() => ({
      promise: Promise.resolve({ ok: false as const, error: "Koleksiyon bu sırada değişti." }),
      abort: () => {},
    }));
    render(
      <CollectionCoverField collection_id={ID} updated_at="v1" initial_cover={null} send={send} />,
    );
    choose();
    fireEvent.click(await screen.findByRole("button", { name: "Bu kapağı kullan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Koleksiyon bu sırada değişti.");
    expect(screen.getByRole("button", { name: "Tekrar yükle" })).toBeEnabled();
    expect(screen.getByTestId("cropper")).toBeInTheDocument();
  });

  it("kaldırma reddedilirse kapak ekranda kalır", async () => {
    remove_collection_cover.mockResolvedValue({
      ok: false,
      error: "Koleksiyon bu sırada değişti.",
    });
    render(<CollectionCoverField collection_id={ID} updated_at="v1" initial_cover={COVER} />);
    fireEvent.click(screen.getByRole("button", { name: "Kapağı kaldır" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Koleksiyon bu sırada değişti.");
    expect(screen.getByAltText("Kapak önizlemesi")).toBeInTheDocument();
  });
});
