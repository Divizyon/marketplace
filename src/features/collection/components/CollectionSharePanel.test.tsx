import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  get_collection_qr_png: vi.fn(),
  get_collection_share_card: vi.fn(),
  set_collection_embed: vi.fn(),
}));
vi.mock("../actions", () => ({ set_collection_embed: actions.set_collection_embed }));
vi.mock("../share-actions", () => ({
  get_collection_qr_png: actions.get_collection_qr_png,
  get_collection_share_card: actions.get_collection_share_card,
}));

import { COLLECTION_CARD_UNAVAILABLE, COLLECTION_QR_UNAVAILABLE } from "../types";
import { CollectionEmbedPermission } from "./CollectionEmbedPermission";
import { CollectionSharePanel, LINK_COPIED, LINK_COPY_FAILED } from "./CollectionSharePanel";
import { CollectionVersionProvider, useCollectionVersion } from "./CollectionVersion";

const PAGE = "https://ornek.test/collections/saglik";
const EMBED = "https://ornek.test/embed/collections/saglik";
const write = vi.fn();
const button = (name: string) => screen.getByRole("button", { name });

function show(embed_url: string | null = EMBED) {
  render(
    <CollectionSharePanel
      slug="saglik"
      title="Sağlık"
      share={{ page_url: PAGE, qr_svg: "<svg></svg>", embed_url }}
    />,
  );
  fireEvent.click(button("Paylaş"));
}

beforeEach(() => {
  vi.clearAllMocks();
  write.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: write },
  });
});

describe("CollectionSharePanel (US-8.2.3)", () => {
  it("Paylaş butonu paneli açıp kapatır", () => {
    show();
    expect(button("Paylaş")).toHaveAttribute("aria-expanded", "true");
    expect(button("Bağlantıyı kopyala")).toBeVisible();
    fireEvent.click(button("Paylaş"));
    expect(button("Paylaş")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Bağlantıyı kopyala" })).not.toBeInTheDocument();
  });

  it("bağlantıyı kopyalar ve sonucu bildirir", async () => {
    show();
    fireEvent.click(button("Bağlantıyı kopyala"));
    expect(await screen.findByText(LINK_COPIED)).toBeInTheDocument();
    expect(write).toHaveBeenCalledWith(PAGE);
  });

  it("kopyalanamazsa ne yapılacağını söyler", async () => {
    write.mockRejectedValue(new Error("izin yok"));
    show();
    fireEvent.click(button("Bağlantıyı kopyala"));
    expect(await screen.findByText(LINK_COPY_FAILED)).toBeInTheDocument();
  });

  it("gömme izni kapalıysa Göm bölümü yoktur", () => {
    show(null);
    expect(screen.queryByText("Göm")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Gömme kodu")).not.toBeInTheDocument();
  });

  it("seçilen temanın kodunu kopyalar", async () => {
    show();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Gömme kodu").value).toContain("theme=light");
    fireEvent.click(button("Koyu"));
    expect(button("Koyu")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("Gömme kodunu kopyala"));
    await screen.findByText("Gömme kodu kopyalandı.");
    expect(write).toHaveBeenCalledWith(expect.stringContaining(`${EMBED}?theme=dark`));
  });

  it("PNG üretilemezse mesaj gösterir", async () => {
    actions.get_collection_qr_png.mockRejectedValue(new Error("ağ"));
    show();
    fireEvent.click(button("QR indir (PNG)"));
    expect(await screen.findByText(COLLECTION_QR_UNAVAILABLE)).toBeInTheDocument();
  });

  it("paylaşım kartını PNG olarak indirir", async () => {
    actions.get_collection_share_card.mockResolvedValue({ ok: true, png_base64: "cG5n" });
    const create = vi.fn<(blob: Blob) => string>(() => "blob:kart");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    const names: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    show();
    fireEvent.click(button("Paylaşım kartını indir"));
    await vi.waitFor(() => expect(names).toEqual(["koleksiyon-saglik-kart.png"]));
    expect(actions.get_collection_share_card).toHaveBeenCalledWith("saglik");
    expect(create.mock.calls[0]?.[0].type).toBe("image/png");
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it("paylaşım kartı üretilemezse mesaj gösterir", async () => {
    actions.get_collection_share_card.mockResolvedValue({
      ok: false,
      error: COLLECTION_CARD_UNAVAILABLE,
    });
    show();
    fireEvent.click(button("Paylaşım kartını indir"));
    expect(await screen.findByText(COLLECTION_CARD_UNAVAILABLE)).toBeInTheDocument();
  });
});

describe("CollectionEmbedPermission", () => {
  const box = () => screen.getByRole("checkbox", { name: /gömülmesine izin ver/ });

  const toggle = (
    <CollectionEmbedPermission collection_id="k" updated_at="v1" initial_allow_embed={false} />
  );

  it("kapalı başlar; sonraki yazım dönen yeni sürümle yapılır", async () => {
    actions.set_collection_embed
      .mockResolvedValueOnce({ ok: true, allow_embed: true, updated_at: "v2" })
      .mockResolvedValueOnce({ ok: true, allow_embed: false, updated_at: "v3" });
    render(toggle);
    expect(box()).not.toBeChecked();
    fireEvent.click(box());
    await vi.waitFor(() => expect(box()).toBeChecked());
    expect(actions.set_collection_embed).toHaveBeenLastCalledWith("k", "v1", true);
    await vi.waitFor(() => expect(box()).toBeEnabled());
    fireEvent.click(box());
    await vi.waitFor(() => expect(box()).not.toBeChecked());
    expect(actions.set_collection_embed).toHaveBeenLastCalledWith("k", "v2", false);
  });

  it("sürümü ekrandaki diğer yazımlarla paylaşır", async () => {
    actions.set_collection_embed.mockResolvedValue({
      ok: true,
      allow_embed: true,
      updated_at: "v2",
    });
    function Version() {
      return <p>Sürüm: {useCollectionVersion("yok")[0]}</p>;
    }
    render(
      <CollectionVersionProvider updated_at="v1">
        {toggle}
        <Version />
      </CollectionVersionProvider>,
    );
    fireEvent.click(box());
    expect(await screen.findByText("Sürüm: v2")).toBeInTheDocument();
  });

  it("kaydedilemezse kutu eski hâlinde kalır", async () => {
    actions.set_collection_embed.mockResolvedValue({ ok: false, error: "Olmadı." });
    render(toggle);
    fireEvent.click(box());
    expect(await screen.findByText("Olmadı.")).toBeInTheDocument();
    expect(box()).not.toBeChecked();
  });
});
