import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DECISION_MESSAGES as M, type DecisionState } from "../../decision/types";
import type { ApprovalAction, PreviewKind, RejectionAction } from "../types";
import { DecisionPanel } from "./DecisionPanel";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const REASON = "Kapak görseli ürünü yansıtmıyor.";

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
  render(<DecisionPanel target={{ kind, has_partner, approve, reject }} />);
  return { approve, reject, user: userEvent.setup() };
}

const approve_button = () => screen.getByRole("button", { name: "Onayla ve yayımla" });
const reject_button = () => screen.getByRole("button", { name: "Geri çevir" });
const submit_reject = () => screen.getByRole("button", { name: "Geri çevirmeyi gönder" });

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
    await user.click(approve_button());
    expect(approve).toHaveBeenCalledWith({}, false);
  });

  it("partner varsa onay kutusu işaretlenmeden onay pasif; işaretlenince true gider", async () => {
    const { approve, user } = setup({ has_partner: true });
    expect(approve_button()).toBeDisabled();
    await user.click(
      screen.getByRole("checkbox", { name: "Partner bu ürünün yayımlanmasını onayladı" }),
    );
    expect(approve_button()).toBeEnabled();
    await user.click(approve_button());
    expect(approve).toHaveBeenCalledWith({}, true);
  });

  it("başarıda kuyruğa döner", async () => {
    const { user } = setup({ approve_result: { success: true, updated_at: "x" } });
    await user.click(approve_button());
    expect(router.push).toHaveBeenCalledWith("/review");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("DB null (stale): 'artık incelemeye açık değil' gösterir, sayfayı yeniler, düğmeler kilitlenir", async () => {
    const { user } = setup({ approve_result: { error: M.stale, stale: true } });
    await user.click(approve_button());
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
    await user.click(approve_button());
    expect(screen.getByRole("alert")).toHaveTextContent(M.partnerApprovalRequired);
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
  });

  it.each([
    ["23514", M.notPublishable],
    ["42501", M.unauthenticated],
  ])("%s mesajı gösterilir, yönlendirme yok", async (_code, message) => {
    const { user } = setup({ approve_result: { error: message } });
    await user.click(approve_button());
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(router.push).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("ham hata metni gösterilmez: yalnızca action'ın döndürdüğü kullanıcı mesajı çizilir", async () => {
    const { user } = setup({ approve_result: { error: M.approveFailed } });
    await user.click(approve_button());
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
    render(<DecisionPanel target={{ kind: "submission", has_partner: false, approve, reject }} />);
    await user.click(approve_button());
    expect(screen.getByRole("button", { name: "Yayımlanıyor…" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Yayımlanıyor…" }));
    expect(approve).toHaveBeenCalledTimes(1);
    resolve({});
  });
});
