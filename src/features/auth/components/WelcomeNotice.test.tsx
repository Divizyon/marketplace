import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WELCOME_COOKIE } from "../account";
import { WelcomeNotice } from "./WelcomeNotice";
import { WELCOME_TOAST_MS, WelcomeToast } from "./WelcomeToast";

const mocks = vi.hoisted(() => ({ has: vi.fn(), getSessionUser: vi.fn(), getAccount: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ has: mocks.has }) }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("../queries", () => ({ getAccount: mocks.getAccount }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  mocks.has.mockReturnValue(true);
  mocks.getSessionUser.mockResolvedValue({ id: "u1" });
  mocks.getAccount.mockResolvedValue({ name: "Ayşe Kaya", photo_url: null });
});
afterEach(() => {
  vi.useRealTimers();
  document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; path=/`;
});

describe("Giriş bildirimi (T-198)", () => {
  it("ilk adla selamlar, çerezi siler ve kendiliğinden kapanır", async () => {
    document.cookie = `${WELCOME_COOKIE}=1; path=/`;
    render(await WelcomeNotice());
    expect(screen.getByRole("status")).toHaveTextContent("Giriş yaptın. Hoş geldin, Ayşe.");
    expect(document.cookie).not.toContain(`${WELCOME_COOKIE}=1`);
    act(() => vi.advanceTimersByTime(WELCOME_TOAST_MS));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("ad okunamazsa adsız selamlar", () => {
    render(<WelcomeToast first_name={null} />);
    expect(screen.getByRole("status")).toHaveTextContent("Giriş yaptın. Hoş geldin.");
  });

  it("çerez yoksa ya da ziyaretçideyse çizilmez, ad okunmaz", async () => {
    mocks.has.mockReturnValue(false);
    expect(await WelcomeNotice()).toBeNull();
    mocks.has.mockReturnValue(true);
    mocks.getSessionUser.mockResolvedValue(null);
    expect(await WelcomeNotice()).toBeNull();
    expect(mocks.getAccount).not.toHaveBeenCalled();
  });
});
