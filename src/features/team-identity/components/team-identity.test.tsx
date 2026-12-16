import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { IdentityFormState, TeamIdentity } from "../types";
import { RemoveContentDialog } from "./RemoveContentDialog";
import { TeamActivityLog } from "./TeamActivityLog";
import { TeamIdentityForm } from "./TeamIdentityForm";

// jsdom <dialog> metotlarını uygulamaz.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

const team: TeamIdentity = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Çınar Ekibi",
  is_active: true,
  public_slug: "cinar-ekibi",
  logo: { path: "t/logo.png", url: "https://ornek.test/logo.png" },
  cover: null,
  story: "Eski metin",
  updated_at: "v1",
};

type Action = (state: IdentityFormState, form_data: FormData) => Promise<IdentityFormState>;

describe("TeamIdentityForm (US-7.3.2)", () => {
  it("üç alanı birlikte gönderir; ikinci kayıt yeni sürümle yapılır", async () => {
    const action = vi.fn<Action>(async () => ({ success: true, updated_at: "v2" }));
    render(<TeamIdentityForm team={team} action={action} public_href="/teams/cinar-ekibi" />);

    fireEvent.click(screen.getByRole("button", { name: "Logo: kaldır" }));
    fireEvent.change(screen.getByLabelText("Hikâye"), { target: { value: "Yeni metin" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByText("Ekip sayfası güncellendi.")).toBeInTheDocument();
    expect(Object.fromEntries(action.mock.calls[0][1])).toEqual({
      expected_updated_at: "v1",
      logo_path: "",
      cover_path: "",
      story: "Yeni metin",
    });

    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
    expect(action.mock.calls[1][1].get("expected_updated_at")).toBe("v2");
  });

  it("çakışmada yazılan metin ekranda kalır", async () => {
    const action = vi.fn<Action>(async () => ({ error: "Siz düzenlerken değişti." }));
    render(<TeamIdentityForm team={team} action={action} public_href={null} />);
    fireEvent.change(screen.getByLabelText("Hikâye"), { target: { value: "Kaybolmasın" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Siz düzenlerken değişti.");
    expect(screen.getByLabelText("Hikâye")).toHaveValue("Kaybolmasın");
    expect(screen.queryByRole("link", { name: "Ekip sayfasını gör" })).toBeNull();
  });

  it("600 karakteri aşınca kaydetmeyi kilitler ve nedenini yazar (AC-7.3.2-03)", () => {
    render(<TeamIdentityForm team={team} action={vi.fn<Action>()} public_href={null} />);
    fireEvent.change(screen.getByLabelText("Hikâye"), { target: { value: "a".repeat(601) } });
    expect(screen.getByRole("button", { name: "Kaydet" })).toBeDisabled();
    expect(screen.getByText("Hikâye en fazla 600 karakter olabilir.")).toBeInTheDocument();
  });

  it("desteklenmeyen dosyayı yüklemeden reddeder", () => {
    render(<TeamIdentityForm team={team} action={vi.fn<Action>()} public_href={null} />);
    fireEvent.change(screen.getByLabelText("Kapak görseli: dosya seç"), {
      target: { files: [new File(["x"], "a.gif", { type: "image/gif" })] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Yalnızca JPEG, PNG ve WebP");
  });
});

describe("görsel seçimi (AC-7.3.2-02)", () => {
  it("yüklenmemiş seçim varken kaydetmeyi kilitler; vazgeçince açılır", () => {
    URL.createObjectURL = vi.fn(() => "blob:sentetik");
    URL.revokeObjectURL = vi.fn();
    render(<TeamIdentityForm team={team} action={vi.fn<Action>()} public_href={null} />);
    fireEvent.change(screen.getByLabelText("Kapak görseli: dosya seç"), {
      target: { files: [new File(["x"], "a.png", { type: "image/png" })] },
    });
    expect(screen.getByRole("button", { name: "Kaydet" })).toBeDisabled();
    expect(screen.getByText(/seçtiğiniz görseli kullanın/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(screen.getByRole("button", { name: "Kaydet" })).toBeEnabled();
  });
});

describe("RemoveContentDialog (AC-7.3.2-04)", () => {
  it("yalnız dolu alanları sunar, seçimi ve gerekçeyi gönderir, başarıda kapanır", async () => {
    const action = vi.fn<(state: unknown, form_data: FormData) => Promise<{ success: boolean }>>(
      async () => ({
        success: true,
      }),
    );
    render(
      <RemoveContentDialog team_name="Çınar Ekibi" fields={["logo", "story"]} action={action} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "İçerik kaldır" }));
    expect(screen.queryByLabelText("Kapak")).toBeNull();
    fireEvent.click(screen.getByLabelText("Logo"));
    fireEvent.change(screen.getByLabelText("Gerekçe (isteğe bağlı)"), {
      target: { value: "Uygunsuz" },
    });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Kaldır" })));
    expect(action).toHaveBeenCalledOnce();
    expect(action.mock.calls[0][1].getAll("fields")).toEqual(["logo"]);
    expect(action.mock.calls[0][1].get("reason")).toBe("Uygunsuz");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("TeamActivityLog (AC-7.3.2-04)", () => {
  it("işlemi, kişiyi, İstanbul saatini ve gerekçeyi gösterir", () => {
    render(
      <TeamActivityLog
        result={{
          ok: true,
          data: [
            {
              id: 1,
              label: "Logo kaldırıldı",
              actor_name: "Deniz Örnek",
              created_at: "2026-12-16T09:30:00Z",
              by_program_team: true,
              reason: "Uygunsuz görsel",
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("Deniz Örnek (Program Ekibi)")).toBeInTheDocument();
    expect(screen.getByText("Gerekçe: Uygunsuz görsel")).toBeInTheDocument();
    expect(screen.getByText(/12:30/)).toBeInTheDocument();
  });
});
