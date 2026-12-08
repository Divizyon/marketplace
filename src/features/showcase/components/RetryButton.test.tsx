import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RetryButton } from "./RetryButton";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

function set_online(value: boolean) {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(value);
}

function go(event: "online" | "offline", value: boolean) {
  set_online(value);
  act(() => {
    window.dispatchEvent(new Event(event));
  });
}

describe("RetryButton", () => {
  beforeEach(() => {
    refresh.mockClear();
    set_online(true);
  });
  afterEach(() => vi.restoreAllMocks());

  it("tıklanınca sayfayı yenilemeden router.refresh çağırır", async () => {
    render(<RetryButton />);
    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("çevrimiçiyken uyarı göstermez", () => {
    render(<RetryButton />);
    expect(screen.queryByText(/Bağlantı yok/)).not.toBeInTheDocument();
  });

  it("çevrimdışı açılırsa uyarı gösterir ve yenilemeyi yapmaz", () => {
    set_online(false);
    render(<RetryButton />);

    expect(screen.getByRole("status")).toHaveTextContent(/Bağlantı yok/);
    expect(screen.getByRole("button", { name: "Yeniden Dene" })).toBeDisabled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("çevrimdışı olunca uyarı çıkar, tıklama router.refresh çağırmaz", async () => {
    render(<RetryButton />);
    go("offline", false);

    expect(screen.getByRole("status")).toHaveTextContent(/Bağlantı yok/);
    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("bağlantı dönünce bir kez otomatik yeniden dener ve uyarıyı kaldırır", () => {
    set_online(false);
    render(<RetryButton />);

    go("online", true);

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Bağlantı yok/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Yeniden Dene|Yükleniyor/ })).toBeInTheDocument();
  });

  it("bağlantı yeniden kopup dönerse her dönüşte bir kez dener", () => {
    render(<RetryButton />);
    go("offline", false);
    go("online", true);
    go("offline", false);
    go("online", true);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("kaldırılınca online dinleyicisini bırakır", () => {
    const { unmount } = render(<RetryButton />);
    unmount();
    go("online", true);
    expect(refresh).not.toHaveBeenCalled();
  });
});
