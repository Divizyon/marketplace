// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactRequestForm } from "./ContactRequestForm";
import { ContactSettingsForm } from "./ContactSettingsForm";
import { ContactInboxSection } from "./ContactInboxSection";

const RECIPIENT_ID = "00000000-0000-4000-8000-000000000001";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ContactRequestForm (T-115)", () => {
  it("renders form fields, updates 1000-char counter, and submits without exposing recipient email", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({ success: true, sent: true });

    const { container } = render(
      <ContactRequestForm
        recipient_id={RECIPIENT_ID}
        recipient_name="Ayşe Yılmaz"
        action={action}
        site_key="test-site-key"
      />,
    );

    expect(container.innerHTML).not.toContain("@");
    await user.type(screen.getByLabelText("Adın"), "Ali Veli");
    await user.type(screen.getByLabelText("E-posta adresin"), "ali@example.com");
    await user.type(screen.getByLabelText("Mesajın"), "Merhaba");
    expect(screen.getByText("7 / 1.000")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "İstek gönder" }));
    expect(action).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("İletişim isteğin gönderildi.")).toBeInTheDocument();
  });

  it("shows unavailable notice and disables submit when Turnstile site key is missing", () => {
    render(
      <ContactRequestForm
        recipient_id={RECIPIENT_ID}
        recipient_name="Ayşe Yılmaz"
        action={vi.fn()}
        site_key=""
      />,
    );

    expect(
      screen.getByText("Bot doğrulaması şu an kullanılamıyor, daha sonra tekrar dene."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "İstek gönder" })).toBeDisabled();
  });
});

describe("ContactSettingsForm (T-115)", () => {
  it("renders unchecked by default and calls action on toggle", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({ success: true, accepts_contact_requests: true });

    render(
      <ContactSettingsForm accepts_contact_requests={false} is_public={true} action={action} />,
    );

    const checkbox = screen.getByRole("checkbox", { name: "İletişim isteği alabilirim" });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);
    expect(action).toHaveBeenCalledTimes(1);
  });
});

describe("ContactInboxSection (T-115)", () => {
  it("lists incoming requests and shows block/unblock controls", () => {
    render(
      <ContactInboxSection
        requests={[
          {
            id: "r1",
            sender_name: "Ali Veli",
            sender_email: "ali@example.com",
            message: "Selam!",
            created_at: "2026-12-17T12:00:00Z",
          },
          {
            id: "r2",
            sender_name: "Spam Kişi",
            sender_email: "spam@example.com",
            message: "Teklif",
            created_at: "2026-12-17T11:00:00Z",
          },
        ]}
        blocks={[{ blocked_email: "spam@example.com", created_at: "2026-12-17T11:30:00Z" }]}
        blockAction={vi.fn()}
        unblockAction={vi.fn()}
      />,
    );

    expect(screen.getByText("Ali Veli")).toBeInTheDocument();
    expect(screen.getByText("Selam!")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Göndereni engelle" })).toBeInTheDocument();
    expect(screen.getByText("Engellendi")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Engeli kaldır" })).toHaveLength(2);
  });
});
