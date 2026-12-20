import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WELCOME_COOKIE } from "../account";

// Sunucu eylemi çizimde çağrılmaz; import zinciri sunucu modüllerine inmesin.
vi.mock("../actions", () => ({ signOut: vi.fn() }));
vi.mock("@/shared/ui/ThemeSwitcher", () => ({ ThemeCycle: () => null }));

const { AccountLinks, ProfileMenu } = await import("./ProfileMenu");

const base = { email: "ayse@example.com", showProgramPanel: false };

afterEach(() => {
  document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; path=/`;
});

describe("Giriş yapıldığı hissedilir (geri bildirim 12)", () => {
  it("hesap düğmesinde ad ve adın baş harfleri görünür", () => {
    render(<ProfileMenu {...base} name="Ayşe Kaya" welcome={false} />);
    expect(screen.getByText("Ayşe Kaya")).toBeInTheDocument();
    expect(screen.getByText("AK")).toBeInTheDocument();
  });

  it("ad okunamazsa Hesabım ve e-postanın baş harfi", () => {
    render(<ProfileMenu {...base} name={null} welcome={false} />);
    expect(screen.getByText("Hesabım")).toBeInTheDocument();
    expect(screen.getByText("A")).toBeInTheDocument();
  });

  it("girişten sonra bir kez Hoş geldin der ve karşılama çerezini siler", () => {
    document.cookie = `${WELCOME_COOKIE}=1; path=/`;
    render(<ProfileMenu {...base} name="Ayşe Kaya" welcome />);
    expect(screen.getByText("Hoş geldin, Ayşe")).toBeInTheDocument();
    expect(document.cookie).not.toContain(`${WELCOME_COOKIE}=1`);
  });

  it("mobil Hesap sayfası adı ve karşılamayı gösterir", () => {
    render(<AccountLinks {...base} name="Ayşe Kaya" welcome />);
    expect(screen.getByText("Hoş geldin, Ayşe")).toBeInTheDocument();
    expect(screen.getByText("ayse@example.com")).toBeInTheDocument();
  });
});
