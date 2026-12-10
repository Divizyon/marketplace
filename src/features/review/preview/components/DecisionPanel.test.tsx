import { Component, type ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DECISION_MESSAGES as M, type DecisionState } from "../../decision/types";
import type { ApprovalAction, PreviewKind, RejectionAction } from "../types";
import { APPROVAL_DIALOG_TEXT, DecisionPanel } from "./DecisionPanel";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
// Gerçek modül korunur: DecisionPanel `unstable_rethrow`, testler `redirect` kullanır.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => router,
}));

const REASON = "Kapak görseli ürünü yansıtmıyor.";
const PRODUCT_NAME = "Örnek Ürün";

// jsdom'da modalın açık/kapalı durumunu open özniteliğiyle taklit et.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  router.push.mockReset();
  router.refresh.mockReset();
});

function setup({
  kind = "submission" as PreviewKind,
  has_partner = false,
  approve_result = {} as DecisionState,
  reject_result = {} as DecisionState,
} = {}) {
  const approve = vi.fn<ApprovalAction>(async () => approve_result);
  const reject = vi.fn<RejectionAction>(async () => reject_result);
  render(
    <DecisionPanel target={{ kind, product_name: PRODUCT_NAME, has_partner, approve, reject }} />,
  );
  return { approve, reject, user: userEvent.setup() };
}

const approve_button = () =>
  within(screen.getByRole("group", { name: "İnceleme kararı" })).getByRole("button", {
    name: "Onayla ve yayımla",
  });
const approval_dialog = () => screen.getByRole("dialog");
/** Onay penceresini açar ve penceredeki onayla gönderir. */
async function confirm_approval(user: ReturnType<typeof userEvent.setup>) {
  await user.click(approve_button());
  await user.click(within(approval_dialog()).getByRole("button", { name: "Onayla ve yayımla" }));
}
const reject_button = () => screen.getByRole("button", { name: "Geri çevir" });
const submit_reject = () => screen.getByRole("button", { name: "Geri çevirmeyi gönder" });

describe("DecisionPanel · kendi ekibinin ürünü (PO 10 Ara · T-002)", () => {
  const OWN = "Kendi ekibinizin ürünü için karar veremezsiniz";

  it("iki düğme aria-disabled, odaklanabilir; title ve aria-describedby görünür açıklamaya bağlı", async () => {
    render(<DecisionPanel target={null} own_team />);
    const user = userEvent.setup();
    const note = screen.getByText(OWN);
    for (const button of [approve_button(), reject_button()]) {
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).not.toBeDisabled();
      expect(button).toHaveAttribute("title", OWN);
      expect(button).toHaveAccessibleDescription(OWN);
      expect(button.getAttribute("aria-describedby")).toBe(note.id);
    }
    await user.tab();
    expect(approve_button()).toHaveFocus();
  });

  it("tıklama pencere ya da ret formu açmaz", async () => {
    render(<DecisionPanel target={null} own_team />);
    const user = userEvent.setup();
    await user.click(approve_button());
    await user.click(reject_button());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("kendi ekibi değilse açıklama yok, diğer pasif durum değişmez", () => {
    render(<DecisionPanel target={null} />);
    expect(screen.queryByText(OWN)).toBeNull();
    expect(approve_button()).toBeDisabled();
    expect(approve_button()).not.toHaveAttribute("title");
  });
});

describe("DecisionPanel", () => {
  it("target yoksa (başvuru incelemede değil) iki düğme de pasif, form açılmaz", () => {
    render(<DecisionPanel target={null} />);
    expect(approve_button()).toBeDisabled();
    expect(reject_button()).toBeDisabled();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("partner yoksa onay kutusu çizilmez, onay partner_approved=false ile gider", async () => {
    const { approve, user } = setup();
    expect(screen.queryByRole("checkbox")).toBeNull();
    await confirm_approval(user);
    expect(approve).toHaveBeenCalledWith({}, false);
  });

  it("partner varsa onay kutusu işaretlenmeden onay pasif; işaretlenince true gider", async () => {
    const { approve, user } = setup({ has_partner: true });
    expect(approve_button()).toBeDisabled();
    await user.click(
      screen.getByRole("checkbox", { name: "Partner bu ürünün yayımlanmasını onayladı" }),
    );
    expect(approve_button()).toBeEnabled();
    await confirm_approval(user);
    expect(approve).toHaveBeenCalledWith({}, true);
  });

  it.each([
    [
      "submission",
      APPROVAL_DIALOG_TEXT.submission.title,
      "“Örnek Ürün” onaylanıp vitrinde yayımlanacak.",
    ],
    [
      "revision",
      APPROVAL_DIALOG_TEXT.revision.title,
      "“Örnek Ürün” ürününün güncellemesi onaylanacak; vitrindeki sürüm bu güncellemeyle değişecek.",
    ],
  ] as const)(
    "%s: onay düğmesi önce ürün adı ve işlemi gösteren pencereyi açar, action çağrılmaz (AC-2.3.1-01)",
    async (kind, title, effect) => {
      const { approve, user } = setup({ kind });
      expect(screen.queryByRole("dialog")).toBeNull();
      await user.click(approve_button());
      const dialog = screen.getByRole("dialog", { name: title });
      expect(dialog).toHaveTextContent(effect);
      expect(approve).not.toHaveBeenCalled();
    },
  );

  it("Vazgeç ve Esc pencereyi kapatır, action çağrılmaz", async () => {
    const { approve, user } = setup();
    await user.click(approve_button());
    expect(fireEvent(approval_dialog(), new Event("cancel", { cancelable: true }))).toBe(true);
    await user.click(within(approval_dialog()).getByRole("button", { name: "Vazgeç" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(approve).not.toHaveBeenCalled();
    expect(approve_button()).toBeEnabled();
  });

  it("hata yanıtında pencere kapanır, mesaj panelde görünür; yeniden açılabilir", async () => {
    const { approve, user } = setup({ approve_result: { error: M.approveFailed } });
    await confirm_approval(user);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(M.approveFailed);
    await confirm_approval(user);
    expect(approve).toHaveBeenCalledTimes(2);
  });

  it("başarıda kuyruğa döner", async () => {
    const { user } = setup({ approve_result: { success: true, updated_at: "x" } });
    await confirm_approval(user);
    expect(router.push).toHaveBeenCalledWith("/review");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("DB null (stale): 'artık incelemeye açık değil' gösterir, sayfayı yeniler, düğmeler kilitlenir", async () => {
    const { user } = setup({ approve_result: { error: M.stale, stale: true } });
    await confirm_approval(user);
    expect(screen.getByRole("alert")).toHaveTextContent("Başvuru artık incelemeye açık değil");
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
    expect(approve_button()).toBeDisabled();
    expect(reject_button()).toBeDisabled();
  });

  it("22023 partner hatası onay kutusunun altında gösterilir", async () => {
    const { user } = setup({
      has_partner: true,
      approve_result: { fieldErrors: { partner_approved: M.partnerApprovalRequired } },
    });
    await user.click(screen.getByRole("checkbox"));
    await confirm_approval(user);
    expect(screen.getByRole("alert")).toHaveTextContent(M.partnerApprovalRequired);
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
  });

  it.each([
    ["23514", M.notPublishable],
    ["42501", M.unauthenticated],
  ])("%s mesajı gösterilir, yönlendirme yok", async (_code, message) => {
    const { user } = setup({ approve_result: { error: message } });
    await confirm_approval(user);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(router.push).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("ham hata metni gösterilmez: yalnızca action'ın döndürdüğü kullanıcı mesajı çizilir", async () => {
    const { user } = setup({ approve_result: { error: M.approveFailed } });
    await confirm_approval(user);
    expect(screen.getByRole("alert")).toHaveTextContent(M.approveFailed);
    expect(document.body).not.toHaveTextContent(/PGRST|violates|exception/i);
  });

  it("ret: gerekçe 20 karakterden kısaysa gönderim pasif, sayaç kırpılmış uzunluğu gösterir", async () => {
    const { reject, user } = setup();
    await user.click(reject_button());
    const reason = screen.getByRole("textbox", { name: "Gerekçe" });
    await user.type(reason, "  1234567890123456789  ");
    expect(screen.getByText("19 karakter · En az 20 karakter")).toBeInTheDocument();
    expect(submit_reject()).toBeDisabled();
    expect(reject).not.toHaveBeenCalled();
  });

  it("ret: kırpılmış gerekçe ve REVISION_FIELDS sırasıyla işaretli alanlar gider", async () => {
    const { reject, user } = setup();
    await user.click(reject_button());
    await user.type(screen.getByRole("textbox", { name: "Gerekçe" }), `  ${REASON}  `);
    const fields = screen.getByRole("group", {
      name: "Düzeltilmesi gereken alanlar (isteğe bağlı)",
    });
    await user.click(within(fields).getByRole("checkbox", { name: "Tanıtım videosu" }));
    await user.click(within(fields).getByRole("checkbox", { name: /Özet/ }));
    await user.click(submit_reject());
    expect(reject).toHaveBeenCalledWith({}, expect.objectContaining({ reason: REASON }));
    const payload = reject.mock.calls[0][1];
    expect(payload.rejected_fields).toHaveLength(2);
    expect(payload.rejected_fields).toContain("video_url");
  });

  it("ret: alan işaretlenmezse rejected_fields null gider; başarıda kuyruğa döner", async () => {
    const { reject, user } = setup({ kind: "revision", reject_result: { success: true } });
    await user.click(reject_button());
    await user.type(screen.getByRole("textbox", { name: "Gerekçe" }), REASON);
    await user.click(submit_reject());
    expect(reject).toHaveBeenCalledWith({}, { reason: REASON, rejected_fields: null });
    expect(router.push).toHaveBeenCalledWith("/review");
  });

  it("ret: 22023 gerekçe hatası alanın altında gösterilir", async () => {
    const { user } = setup({ reject_result: { fieldErrors: { reason: M.reasonTooShort } } });
    await user.click(reject_button());
    await user.type(screen.getByRole("textbox", { name: "Gerekçe" }), REASON);
    await user.click(submit_reject());
    expect(screen.getByRole("alert")).toHaveTextContent(M.reasonTooShort);
    expect(screen.getByRole("textbox", { name: "Gerekçe" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("ret formu açıkken onay pasif; vazgeçince form kapanır", async () => {
    const { user } = setup();
    await user.click(reject_button());
    expect(approve_button()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(screen.queryByRole("textbox", { name: "Gerekçe" })).toBeNull();
    expect(approve_button()).toBeEnabled();
  });

  it("işlem sürerken düğmeler pasif: mükerrer tıklama ikinci istek göndermez", async () => {
    let resolve: (state: DecisionState) => void = () => {};
    const approve = vi.fn<ApprovalAction>(() => new Promise<DecisionState>((r) => (resolve = r)));
    const reject = vi.fn<RejectionAction>(async () => ({}));
    const user = userEvent.setup();
    render(
      <DecisionPanel
        target={{
          kind: "submission",
          product_name: PRODUCT_NAME,
          has_partner: false,
          approve,
          reject,
        }}
      />,
    );
    await confirm_approval(user);
    const dialog = approval_dialog();
    const pending = within(dialog).getByRole("button", { name: "Yayımlanıyor…" });
    expect(pending).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Vazgeç" })).toBeDisabled();
    expect(approve_button()).toBeDisabled();
    // Esc tarayıcıda iptal edilebilir `cancel` olayı üretir; istek sürerken engellenir.
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(false);
    await user.click(pending);
    expect(approve).toHaveBeenCalledTimes(1);
    resolve({});
  });
});

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p>Hata sınırı</p> : this.props.children;
  }
}

describe("DecisionPanel · bağlantı hatası (AC-2.3.1-03 · TS-F2.3-006)", () => {
  let online: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  });
  afterEach(() => online.mockRestore());

  function render_panel(approve: ApprovalAction, reject: RejectionAction = vi.fn()) {
    render(
      <Boundary>
        <DecisionPanel
          target={{
            kind: "submission",
            product_name: PRODUCT_NAME,
            has_partner: false,
            approve,
            reject,
          }}
        />
      </Boundary>,
    );
    return userEvent.setup();
  }

  async function open_reject(user: ReturnType<typeof userEvent.setup>) {
    await user.click(reject_button());
    await user.type(screen.getByRole("textbox", { name: "Gerekçe" }), REASON);
    await user.click(submit_reject());
  }

  it("onay: çevrimdışıyken istek gönderilmez; pencere kapanır, mesaj panelde görünür", async () => {
    online.mockReturnValue(false);
    const approve = vi.fn<ApprovalAction>();
    const user = render_panel(approve);
    await confirm_approval(user);

    expect(approve).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(M.approveNetwork);
    expect(approve_button()).toBeEnabled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("onay: istek ağda düşerse hata sayfası yerine bağlantı mesajı; yeniden denenebilir", async () => {
    const approve = vi
      .fn<ApprovalAction>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ success: true, updated_at: "x" });
    const user = render_panel(approve);
    await confirm_approval(user);

    expect(screen.getByRole("alert")).toHaveTextContent(M.approveNetwork);
    expect(screen.queryByText("Hata sınırı")).toBeNull();
    await confirm_approval(user);
    expect(approve).toHaveBeenCalledTimes(2);
    expect(router.push).toHaveBeenCalledWith("/review");
  });

  it("onay: beklenmeyen hatada genel mesaj gösterilir, hata sayfası açılmaz", async () => {
    const user = render_panel(vi.fn<ApprovalAction>().mockRejectedValue(new Error("beklenmeyen")));
    await confirm_approval(user);

    expect(screen.getByRole("alert")).toHaveTextContent(M.unexpected);
    expect(screen.queryByText("Hata sınırı")).toBeNull();
  });

  it("ret: çevrimdışıyken istek gönderilmez; gerekçe korunur, mesaj gösterilir", async () => {
    online.mockReturnValue(false);
    const reject = vi.fn<RejectionAction>();
    const user = render_panel(vi.fn(), reject);
    await open_reject(user);

    expect(reject).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(M.rejectNetwork);
    expect(screen.getByRole("textbox", { name: "Gerekçe" })).toHaveValue(REASON);
    expect(submit_reject()).toBeEnabled();
  });

  it("ret: istek ağda düşerse bağlantı mesajı, beklenmeyen hatada genel mesaj", async () => {
    const reject = vi
      .fn<RejectionAction>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new Error("beklenmeyen"));
    const user = render_panel(vi.fn(), reject);
    await open_reject(user);
    expect(screen.getByRole("alert")).toHaveTextContent(M.rejectNetwork);

    await user.click(submit_reject());
    expect(screen.getByRole("alert")).toHaveTextContent(M.unexpected);
    expect(reject).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Hata sınırı")).toBeNull();
  });

  it("Next yönlendirmesini (oturum düştü) yutmaz", async () => {
    const { redirect } = await import("next/navigation");
    let redirect_error: unknown;
    try {
      redirect("/login");
    } catch (error) {
      redirect_error = error;
    }
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = render_panel(vi.fn<ApprovalAction>().mockRejectedValue(redirect_error));
    await confirm_approval(user);

    expect(await screen.findByText("Hata sınırı")).toBeInTheDocument();
  });
});
