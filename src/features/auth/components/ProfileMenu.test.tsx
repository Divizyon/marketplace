import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WELCOME_COOKIE } from "../account";

// Sunucu eylemi çizimde çağrılmaz; import zinciri sunucu modüllerine inmesin.
vi.mock("../actions", () => ({ signOut: vi.fn() }));
vi.mock("@/shared/ui/ThemeSwitcher", () => ({ ThemeCycle: () => null }));

const { AccountLinks, PROFILE_CLOSED_NOTE, ProfileMenu } = await import("./ProfileMenu");

const base = {
  email: "ayse@example.com",
  user_id: "11111111-1111-4111-8111-111111111111",
  photo_url: null,
  showProgramPanel: false,
  profileHref: null,
};

const robot = () => screen.getByRole("button").querySelector('svg[viewBox="0 0 100 100"]');

afterEach(() => {
  document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; path=/`;
});

describe("Giriş yapıldığı hissedilir (geri bildirim 12)", () => {
  it("hesap düğmesinde ad ve robot avatar görünür (T-197)", () => {
    render(<ProfileMenu {...base} name="Ayşe Kaya" welcome={false} />);
    expect(screen.getByText("Ayşe Kaya")).toBeInTheDocument();
    expect(robot()).toBeInTheDocument();
  });

  it("fotoğraf varsa fotoğraf, açılamazsa robot (T-197)", () => {
    const photo_url = "https://example.invalid/a.jpg";
    render(<ProfileMenu {...base} photo_url={photo_url} name="Ayşe Kaya" welcome={false} />);
    expect(screen.getByTestId("member-photo")).toHaveAttribute("src", photo_url);
    expect(robot()).not.toBeInTheDocument();
    fireEvent.error(screen.getByTestId("member-photo"));
    expect(robot()).toBeInTheDocument();
  });

  it("ad okunamazsa Hesabım ve robot avatar", () => {
    render(<ProfileMenu {...base} name={null} welcome={false} />);
    expect(screen.getByText("Hesabım")).toBeInTheDocument();
    expect(robot()).toBeInTheDocument();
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

describe("Profilim bağlantısı (T-150)", () => {
  it("profil sayfası açıksa kendi profiline gider", () => {
    render(
      <AccountLinks
        {...base}
        name="Ayşe Kaya"
        welcome={false}
        profileHref="/participants/11111111-1111-4111-8111-111111111111"
      />,
    );
    expect(screen.getByRole("link", { name: "Profilim" })).toHaveAttribute(
      "href",
      "/participants/11111111-1111-4111-8111-111111111111",
    );
    expect(screen.queryByText(PROFILE_CLOSED_NOTE)).not.toBeInTheDocument();
  });

  it("vitrine açık ürünü yoksa pasif görünür ve nedenini söyler", () => {
    render(<AccountLinks {...base} name="Ayşe Kaya" welcome={false} profileHref={null} />);
    const link = screen.getByRole("link", { name: "Profilim" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).not.toHaveAttribute("href");
    expect(link).toHaveAccessibleDescription(PROFILE_CLOSED_NOTE);
  });
});
