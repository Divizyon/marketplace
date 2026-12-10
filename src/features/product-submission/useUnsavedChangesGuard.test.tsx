import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUnsavedChangesGuard } from "./useUnsavedChangesGuard";

function Page({ dirty }: { dirty: boolean }) {
  useUnsavedChangesGuard(dirty);
  return (
    <div>
      <a href="/baska-sayfa">Ürünlerim</a>
      <a href="/baska-sayfa" target="_blank">
        Yeni sekme
      </a>
      <a href="https://example.org/">Dış</a>
      <a href="#bolum">Çapa</a>
    </div>
  );
}

// Tıklama window'a ulaştıysa korumanın durdurmadığı anlamına gelir; jsdom'un uygulamadığı gerçek
// gezinme orada iptal edilir. Durdurulduysa dinleyici hiç çalışmaz ve `defaultPrevented` korumadan gelir.
function click(label: string, init: MouseEventInit = {}) {
  const link = [...document.querySelectorAll("a")].find((a) => a.textContent === label)!;
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  let reached = false;
  window.addEventListener(
    "click",
    (e) => {
      reached = true;
      e.preventDefault();
    },
    { once: true },
  );
  link.dispatchEvent(event);
  return { defaultPrevented: !reached && event.defaultPrevented };
}

describe("useUnsavedChangesGuard", () => {
  let confirmSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    window.history.replaceState(null, "", window.location.href);
    confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("dirty iken iç bağlantı tıklaması onay ister, iptalde gezinmeyi durdurur", () => {
    render(<Page dirty />);
    expect(click("Ürünlerim").defaultPrevented).toBe(true);
    expect(confirmSpy).toHaveBeenCalledOnce();
  });

  it("onaylanırsa gezinme sürer", () => {
    confirmSpy.mockReturnValue(true);
    render(<Page dirty />);
    expect(click("Ürünlerim").defaultPrevented).toBe(false);
    expect(confirmSpy).toHaveBeenCalledOnce();
  });

  it("dirty değilken hiçbir şey yapmaz", () => {
    const push = vi.spyOn(window.history, "pushState");
    render(<Page dirty={false} />);
    expect(click("Ürünlerim").defaultPrevented).toBe(false);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  });

  it("dirty false olunca (başarılı kayıt) koruma kalkar", () => {
    const view = render(<Page dirty />);
    view.rerender(<Page dirty={false} />);
    expect(click("Ürünlerim").defaultPrevented).toBe(false);
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it.each([
    ["yeni sekme", () => click("Yeni sekme")],
    ["dış bağlantı", () => click("Dış")],
    ["sayfa içi çapa", () => click("Çapa")],
    ["ctrl tıklama", () => click("Ürünlerim", { ctrlKey: true })],
    ["meta tıklama", () => click("Ürünlerim", { metaKey: true })],
    ["shift tıklama", () => click("Ürünlerim", { shiftKey: true })],
    ["orta tuş", () => click("Ürünlerim", { button: 1 })],
  ])("dirty iken bile %s uyarı çıkarmaz", (_name, act) => {
    render(<Page dirty />);
    expect(act().defaultPrevented).toBe(false);
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("sekme kapatma/yenilemeyi yakalar", () => {
    render(<Page dirty />);
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it("geri tuşunda onay ister; iptalde koruma girdisini yeniden ekler, onayda bir adım geri gider", () => {
    const push = vi.spyOn(window.history, "pushState");
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    render(<Page dirty />);
    expect(push).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(confirmSpy).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledTimes(2);
    expect(back).not.toHaveBeenCalled();

    confirmSpy.mockReturnValue(true);
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(back).toHaveBeenCalledOnce();
  });

  it("başarılı kayıtta koruma girdisinden çıkar ve sonraki düzenlemede yalnız bir girdi açar", () => {
    const history = window.history;
    const previous_state = { previous: true };
    history.replaceState(previous_state, "", window.location.href);
    const push = vi.spyOn(history, "pushState");
    const back = vi.spyOn(history, "back").mockImplementation(() => {
      history.replaceState(previous_state, "", window.location.href);
      window.dispatchEvent(new PopStateEvent("popstate", { state: previous_state }));
    });
    const view = render(<Page dirty />);
    view.rerender(<Page dirty={false} />);
    expect(back).toHaveBeenCalledOnce();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(history.state).toEqual(previous_state);

    view.rerender(<Page dirty />);
    expect(push).toHaveBeenCalledTimes(2);
    view.rerender(<Page dirty={false} />);
    expect(back).toHaveBeenCalledTimes(2);
    expect(history.state).toEqual(previous_state);
  });

  it("farklı adrese ulaşan geçmiş hareketinde fazladan ileri ya da geri gitmez", () => {
    const history = window.history;
    const href = window.location.href;
    const back = vi.spyOn(history, "back").mockImplementation(() => {});
    render(<Page dirty />);
    history.replaceState(null, "", "/baska-sayfa");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();
    history.replaceState(null, "", href);
  });
});
