import { Component, type ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RevisionActionState } from "../revision-types";
import { SUBMIT_REVISION_MESSAGES, SubmitRevisionForm } from "./SubmitRevisionForm";

type RevisionAction = (prev: RevisionActionState, fd: FormData) => Promise<RevisionActionState>;
const action = vi.fn<RevisionAction>();

// Sentetik kimlikler.
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
const V1 = "2026-12-05T10:00:00+00:00";

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p>Hata sınırı</p> : this.props.children;
  }
}

function renderForm() {
  return render(
    <Boundary>
      <SubmitRevisionForm
        productId={PRODUCT_ID}
        revision={{ id: REVISION_ID, updated_at: V1, hasChanges: true }}
        unsavedChanges={false}
        action={action}
      />
    </Boundary>,
  );
}

const submitButton = () => screen.getByRole("button", { name: "İncelemeye Gönder" });
let online: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  action.mockResolvedValue({ success: true });
});

afterEach(() => online.mockRestore());

describe("SubmitRevisionForm · bağlantı hatası (AC-1.1.5-06 · TS-F1.1-062)", () => {
  it("çevrimdışıyken sunucuya gitmez, anlaşılır hata gösterir ve düğme açık kalır", async () => {
    online.mockReturnValue(false);
    renderForm();
    await userEvent.click(submitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(SUBMIT_REVISION_MESSAGES.network);
    expect(action).not.toHaveBeenCalled();
    expect(submitButton()).toBeEnabled();
    expect(screen.queryByText("Hata sınırı")).not.toBeInTheDocument();
  });

  it("istek ağda düşerse (Failed to fetch) hata sayfası yerine bağlantı mesajı gösterir", async () => {
    action.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderForm();
    await userEvent.click(submitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(SUBMIT_REVISION_MESSAGES.network);
    expect(screen.queryByText("Hata sınırı")).not.toBeInTheDocument();
  });

  it("beklenmeyen hatada genel mesaj gösterir, hata sayfasına düşmez", async () => {
    action.mockRejectedValueOnce(new Error("beklenmeyen"));
    renderForm();
    await userEvent.click(submitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(SUBMIT_REVISION_MESSAGES.unexpected);
    expect(screen.queryByText("Hata sınırı")).not.toBeInTheDocument();
  });

  it("bağlantı hatasından sonra aynı revizyon ve sürümle yeniden gönderilebilir", async () => {
    action.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderForm();
    await userEvent.click(submitButton());
    await screen.findByRole("alert");

    await userEvent.click(submitButton());
    expect(action).toHaveBeenCalledTimes(2);
    const fd = action.mock.calls[1][1];
    expect(fd.get("product_id")).toBe(PRODUCT_ID);
    expect(fd.get("revision_id")).toBe(REVISION_ID);
    expect(fd.get("revision_updated_at")).toBe(V1);
  });

  it("sunucunun döndürdüğü hatayı eskisi gibi gösterir", async () => {
    action.mockResolvedValueOnce({ error: "Gönderilmedi; sayfayı yenileyin." });
    renderForm();
    await userEvent.click(submitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Gönderilmedi; sayfayı yenileyin.");
  });

  it("Next yönlendirmesini (oturum düştü) yutmaz", async () => {
    let redirectError: unknown;
    try {
      redirect("/login");
    } catch (error) {
      redirectError = error;
    }
    action.mockRejectedValueOnce(redirectError);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    renderForm();
    await userEvent.click(submitButton());

    expect(await screen.findByText("Hata sınırı")).toBeInTheDocument();
    consoleError.mockRestore();
  });
});
