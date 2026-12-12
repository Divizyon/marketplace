import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { AllowlistEmailSender, LogEmailSender, ResendEmailSender, create_email_sender, mask_email } =
  await import("./email");
const {
  get_email_config,
  is_production_email_env,
  normalize_app_url,
  normalize_notify_email,
  parse_email_allowlist,
} = await import("./email-config");

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("mask_email", () => {
  it("adresi a***@alan.com biçiminde maskeler", () => {
    expect(mask_email("arda@divizyon.dev")).toBe("a***@divizyon.dev");
    expect(mask_email("x@example.test")).toBe("x***@example.test");
    expect(mask_email("gecersiz")).toBe("***");
  });
});

describe("email-config", () => {
  it("yalnız VERCEL_ENV === production iken true döner", () => {
    expect(is_production_email_env("production")).toBe(true);
    expect(is_production_email_env("preview")).toBe(false);
    expect(is_production_email_env("development")).toBe(false);
    expect(is_production_email_env(undefined)).toBe(false);
  });

  it("izin listesini virgülle ayırır, kırpar ve küçük harfe çevirir", () => {
    const list = parse_email_allowlist(" Ali@Divizyon.dev , , veli@divizyon.dev ");
    expect(list.has("ali@divizyon.dev")).toBe(true);
    expect(list.has("veli@divizyon.dev")).toBe(true);
    expect(list.size).toBe(2);
  });

  it("APP_URL geçerliyse sondaki / işaretini temizler, geçersizse undefined döner", () => {
    expect(normalize_app_url("https://marketplace.divizyon.dev/")).toBe(
      "https://marketplace.divizyon.dev",
    );
    expect(normalize_app_url("ftp://ornek.test")).toBeUndefined();
    expect(normalize_app_url("")).toBeUndefined();
  });

  it("REVIEW_NOTIFY_EMAIL kırpılır; boş ya da @ içermiyorsa undefined döner", () => {
    expect(normalize_notify_email(" program@example.test ")).toBe("program@example.test");
    expect(normalize_notify_email("gecersiz")).toBeUndefined();
    expect(normalize_notify_email("  ")).toBeUndefined();
    expect(normalize_notify_email(undefined)).toBeUndefined();
  });

  it("get_email_config tüm env değerlerini okur", () => {
    const cfg = get_email_config({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      RESEND_API_KEY: "re_test_key",
      EMAIL_FROM: "Marketplace <no-reply@example.test>",
      EMAIL_ALLOWLIST: "test@example.test",
      APP_URL: "https://marketplace.divizyon.dev/",
      REVIEW_NOTIFY_EMAIL: "program@example.test",
    } as unknown as NodeJS.ProcessEnv);
    expect(cfg.is_production).toBe(false);
    expect(cfg.resend_api_key).toBe("re_test_key");
    expect(cfg.from).toBe("Marketplace <no-reply@example.test>");
    expect(cfg.allowlist.has("test@example.test")).toBe(true);
    expect(cfg.app_url).toBe("https://marketplace.divizyon.dev");
    expect(cfg.review_notify_email).toBe("program@example.test");
  });
});

describe("AllowlistEmailSender", () => {
  it("production dışında izin listesinde olmayan adrese göndermez, maskeli log yazar", async () => {
    const inner = { send: vi.fn() };
    const sender = new AllowlistEmailSender(inner, new Set(["izinli@example.test"]), false);

    const result = await sender.send({
      to: "yasakli@example.test",
      subject: "Konu",
      text: "Metin",
    });

    expect(result).toEqual({ status: "blocked_by_allowlist" });
    expect(inner.send).not.toHaveBeenCalled();
    expect(console.info).toHaveBeenCalledWith(
      "[review] email_blocked_by_allowlist:",
      "y***@example.test",
      "Konu",
    );
  });

  it("production dışında izin listesindeki adrese büyük/küçük harf fark etmeksizin gönderir", async () => {
    const inner = { send: vi.fn().mockResolvedValue({ status: "sent" }) };
    const sender = new AllowlistEmailSender(inner, new Set(["izinli@example.test"]), false);

    const result = await sender.send({
      to: "IZINLI@Example.Test",
      subject: "Konu",
      text: "Metin",
    });

    expect(result).toEqual({ status: "sent" });
    expect(inner.send).toHaveBeenCalledTimes(1);
  });

  it("VERCEL_ENV === production iken izin listesi olmadan herkese gönderir", async () => {
    const inner = { send: vi.fn().mockResolvedValue({ status: "sent" }) };
    const sender = new AllowlistEmailSender(inner, new Set(), true);

    const result = await sender.send({
      to: "herkes@example.test",
      subject: "Konu",
      text: "Metin",
    });

    expect(result).toEqual({ status: "sent" });
    expect(inner.send).toHaveBeenCalledTimes(1);
  });
});

describe("LogEmailSender ve ResendEmailSender", () => {
  it("anahtar veya from yoksa create_email_sender log adaptörünü seçer", async () => {
    const sender = create_email_sender({
      resend_api_key: undefined,
      from: undefined,
      allowlist: new Set(["uye@example.test"]),
      app_url: undefined,
      is_production: false,
    });
    const res = await sender.send({ to: "uye@example.test", subject: "Test", text: "Merhaba" });
    expect(res).toEqual({ status: "logged" });
    expect(console.info).toHaveBeenCalledWith(
      "[review] email_logged:",
      "u***@example.test",
      "Test",
    );
  });

  it("ResendEmailSender başarılı gönderimde sent döner", async () => {
    const sendMock = vi.fn().mockResolvedValue({ data: { id: "email_1" }, error: null });
    const sender = new ResendEmailSender("re_key", "no-reply@example.test", {
      emails: { send: sendMock } as never,
    });

    await expect(
      sender.send({ to: "uye@example.test", subject: "Konu", text: "Düz metin" }),
    ).resolves.toEqual({ status: "sent" });
    expect(sendMock).toHaveBeenCalledWith({
      from: "no-reply@example.test",
      to: "uye@example.test",
      subject: "Konu",
      text: "Düz metin",
    });
  });

  it("ResendEmailSender API hatasını fırlatmaz, failed döner ve maskeli loglar", async () => {
    const sendMock = vi.fn().mockResolvedValue({ data: null, error: { message: "rate limit" } });
    const sender = new ResendEmailSender("re_key", "no-reply@example.test", {
      emails: { send: sendMock } as never,
    });

    await expect(
      sender.send({ to: "uye@example.test", subject: "Konu", text: "Düz metin" }),
    ).resolves.toEqual({ status: "failed", error: "rate limit" });
    expect(console.error).toHaveBeenCalledWith(
      "[review] email_send_failed:",
      "u***@example.test",
      "rate limit",
    );
  });

  it("LogEmailSender doğrudan çağrıldığında maskeli loglar", async () => {
    const sender = new LogEmailSender();
    await expect(sender.send({ to: "a@b.test", subject: "S", text: "T" })).resolves.toEqual({
      status: "logged",
    });
  });
});
