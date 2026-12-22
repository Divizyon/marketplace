import { act, fireEvent, render, screen } from "@testing-library/react";
import Link from "next/link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MemberPreview,
  PREVIEW_CLOSE_DELAY_MS,
  PREVIEW_OPEN_DELAY_MS,
  PROFILE_LINK_TEXT,
} from "./MemberPreview";

// Sentetik veri (repo public, gerçek kişi verisi kullanılmaz).
function renderPreview(photo_url: string | null = null, user_id?: string) {
  render(
    <ul>
      <li>
        <MemberPreview
          href="/participants/u1"
          name="Deneme Kişi"
          headline="Sentetik başlık"
          photo_url={photo_url}
          user_id={user_id}
          initials="DK"
          avatar_mix="30%"
        >
          <Link href="/participants/u1">Deneme Kişi</Link>
          <span>Tasarım</span>
        </MemberPreview>
      </li>
      <li>
        <Link href="/baska">Başka bağlantı</Link>
      </li>
    </ul>,
  );
  const trigger = screen.getByRole("link", { name: "Deneme Kişi" });
  return { trigger, row: trigger.parentElement as HTMLElement };
}

const card = () => screen.queryByTestId("member-preview");

describe("MemberPreview (T-114 · AC-7.1.4-02)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fareyle 300ms sonra açılır, ayrılınca 150ms sonra kapanır; kartta açık kalır", () => {
    const { row } = renderPreview();
    fireEvent.pointerOver(row, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(PREVIEW_OPEN_DELAY_MS - 1));
    expect(card()).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(card()).toBeInTheDocument();
    expect(card()).toHaveAccessibleName("Deneme Kişi");
    expect(card()).toHaveTextContent("Sentetik başlık");
    expect(screen.getByRole("link", { name: PROFILE_LINK_TEXT })).toHaveAttribute(
      "href",
      "/participants/u1",
    );

    // Satırdan ayrılıp kartın üstüne gelmek: kapanma iptal olur.
    fireEvent.pointerOut(row, { pointerType: "mouse", relatedTarget: document.body });
    act(() => vi.advanceTimersByTime(PREVIEW_CLOSE_DELAY_MS - 1));
    fireEvent.pointerOver(card() as HTMLElement, {
      pointerType: "mouse",
      relatedTarget: document.body,
    });
    act(() => vi.advanceTimersByTime(PREVIEW_CLOSE_DELAY_MS));
    expect(card()).toBeInTheDocument();

    fireEvent.pointerOut(row, { pointerType: "mouse", relatedTarget: document.body });
    act(() => vi.advanceTimersByTime(PREVIEW_CLOSE_DELAY_MS));
    expect(card()).not.toBeInTheDocument();
  });

  it("dokunmatik cihazda açılmaz; dokunma bağlantıyla profile gider", () => {
    const { row, trigger } = renderPreview();
    fireEvent.pointerOver(row, { pointerType: "touch" });
    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    fireEvent.focus(trigger);
    act(() => vi.advanceTimersByTime(PREVIEW_OPEN_DELAY_MS * 2));
    expect(card()).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("href", "/participants/u1");
  });

  it("klavye odağında hemen açılır, Esc kapatır, odak satırdan çıkınca kapanır", () => {
    const { trigger } = renderPreview();
    act(() => trigger.focus());
    expect(card()).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(card()).not.toBeInTheDocument();

    act(() => trigger.blur());
    act(() => trigger.focus());
    expect(card()).toBeInTheDocument();
    // Karttaki bağlantıya geçmek kartı kapatmaz.
    act(() => screen.getByRole("link", { name: PROFILE_LINK_TEXT }).focus());
    expect(card()).toBeInTheDocument();
    // Esc karttayken kartı kapatır, odak satırdaki ad bağlantısına döner ve kart yeniden açılmaz.
    fireEvent.keyDown(screen.getByRole("link", { name: PROFILE_LINK_TEXT }), { key: "Escape" });
    expect(card()).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    act(() => screen.getByRole("link", { name: "Başka bağlantı" }).focus());
    expect(card()).not.toBeInTheDocument();
  });

  it("odak vermeyen bir tıklamadan sonra ilk klavye odağı kartı açar", () => {
    const { row, trigger } = renderPreview();
    // Satıra basılır ama odak gelmez (ör. bağlantı dışında boş alana tıklama).
    fireEvent.pointerDown(row, { pointerType: "mouse" });
    fireEvent.click(row);
    act(() => vi.runOnlyPendingTimers());
    act(() => trigger.focus());
    expect(card()).toBeInTheDocument();
  });

  it("tıklama hiç gelmese de işaret süre sonunda sıfırlanır", () => {
    const { row, trigger } = renderPreview();
    fireEvent.pointerDown(row, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(1000));
    act(() => trigger.focus());
    expect(card()).toBeInTheDocument();
  });

  it("fareyle açılan kart, odak satırda değilken de Esc ile kapanır", () => {
    const { row } = renderPreview();
    fireEvent.pointerOver(row, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(PREVIEW_OPEN_DELAY_MS));
    expect(card()).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(card()).not.toBeInTheDocument();
  });

  it("fotoğraf varsa kartta fotoğraf, açılamazsa robot", () => {
    const { trigger } = renderPreview("https://example.invalid/u1.jpg", "u1");
    act(() => trigger.focus());
    expect(screen.getByTestId("member-photo")).toHaveAttribute(
      "src",
      "https://example.invalid/u1.jpg",
    );
    expect(card()?.querySelector("svg")).not.toBeInTheDocument();
    fireEvent.error(screen.getByTestId("member-photo"));
    expect(screen.queryByTestId("member-photo")).not.toBeInTheDocument();
    expect(card()?.querySelector("svg")).toBeInTheDocument();
  });

  it("fotoğraf yoksa ve kimlik biliniyorsa robot çizilir (T-197)", () => {
    const { trigger } = renderPreview(null, "u1");
    act(() => trigger.focus());
    expect(card()?.querySelector("svg")).toBeInTheDocument();
    expect(card()).not.toHaveTextContent("DK");
  });

  it("fotoğraf ve kimlik yoksa baş harfler çizilir", () => {
    const { trigger } = renderPreview(null);
    act(() => trigger.focus());
    expect(screen.queryByTestId("member-photo")).not.toBeInTheDocument();
    expect(card()).toHaveTextContent("DK");
  });
});
