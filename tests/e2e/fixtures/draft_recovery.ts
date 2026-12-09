import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseEnv } from "node:util";
import { expect, type Browser, type Page, type Request } from "@playwright/test";

const dev_origin = "https://jfjokuwlnrewogmpdhix.supabase.co";
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const draft_rpcs = new Set([
  "create_draft_product",
  "update_draft_product",
  "delete_draft_product",
]);
export const expiry_message = "Oturumunuz sona erdi, değişiklikleriniz kaydedilemedi";

export function draft_credentials() {
  const email = process.env.T015_E2E_EMAIL;
  const password = process.env.T015_E2E_PASSWORD;
  const user_id = process.env.T015_E2E_USER_ID;
  return email && password && user_id && uuid.test(user_id)
    ? { email, password, user_id }
    : undefined;
}

export function save_request(request: Request) {
  return request.method() === "POST" && Boolean(request.headers()["next-action"]);
}

export const product_name = (page: Page) => page.getByLabel("Ad (3–60 karakter)");
const slug = (page: Page) => page.getByLabel("Sayfa adresi (slug)");

async function listen(server: ReturnType<typeof createServer>) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return (server.address() as AddressInfo).port;
}

function close(server: ReturnType<typeof createServer>) {
  server.closeAllConnections();
  return new Promise<void>((done) => server.close(() => done()));
}

async function local_dev_key() {
  const local = await readFile(".env.local", "utf8").catch(() => "");
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    parseEnv(local).NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key?.startsWith("sb_publishable_") || key.includes("placeholder")) {
    throw new Error("Ortak dev için yerel publishable key gerekli.");
  }
  return key;
}

function reply(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

function token_subject(authorization?: string) {
  try {
    const payload = authorization?.split(".")[1];
    return payload ? JSON.parse(Buffer.from(payload, "base64url").toString()).sub : undefined;
  } catch {
    return;
  }
}

async function isolated_project(root: string, automatic: boolean) {
  for (const path of ["src", "package.json", "tsconfig.json", "next.config.ts"]) {
    await cp(resolve(path), join(root, path), { recursive: true });
  }
  await symlink(
    resolve("node_modules"),
    join(root, "node_modules"),
    process.platform === "win32" ? "junction" : "dir",
  );
  if (!automatic) return;
  const form = join(root, "src/features/product-submission/components/ProductForm.tsx");
  const source = await readFile(form, "utf8");
  if (!source.includes("automatic: false")) throw new Error("Otomatik kayıt kapısı bulunamadı.");
  await writeFile(form, source.replace("automatic: false", "automatic: true"));
}

export async function start_draft_fixture(
  account: NonNullable<ReturnType<typeof draft_credentials>>,
  automatic: boolean,
) {
  const key = await local_dev_key();
  const root = await mkdtemp(join(tmpdir(), "marketplace-t015-e2e-"));
  const own_drafts = new Map<string, string>();
  let verified_authorization: string | undefined;
  let permitted_auth_reads: number | undefined;
  let expiry_reached = false;
  let writes = 0;
  let app: ChildProcess | undefined;

  async function relay(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? "/", dev_origin);
    if (url.origin !== dev_origin) return reply(response, 403, { message: "Dev dışı istek" });
    const authorization = request.headers.authorization;
    const verifies_user = url.pathname === "/auth/v1/user";
    if (
      verifies_user &&
      authorization &&
      authorization === verified_authorization &&
      permitted_auth_reads !== undefined
    ) {
      if (permitted_auth_reads === 0) {
        expiry_reached = true;
        return reply(response, 401, { code: "session_not_found", msg: "T-015 oturum testi" });
      }
      permitted_auth_reads--;
    }

    const method = request.method ?? "GET";
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body = chunks.length ? Buffer.concat(chunks).toString("utf8") : undefined;
    const read_rpc =
      method === "POST" &&
      authorization === verified_authorization &&
      Boolean(authorization) &&
      ["/rest/v1/rpc/is_product_member", "/rest/v1/rpc/has_permission"].includes(url.pathname);
    if (url.pathname.startsWith("/rest/") && method !== "GET" && method !== "HEAD" && !read_rpc) {
      const rpc = url.pathname.split("/").at(-1);
      const input = JSON.parse(body ?? "{}");
      if (
        method !== "POST" ||
        !rpc ||
        !draft_rpcs.has(rpc) ||
        !own_drafts.has(input.p_id) ||
        token_subject(authorization) !== account.user_id
      ) {
        return reply(response, 403, {
          message: "Test yalnızca bu çalışmanın taslaklarına yazabilir.",
        });
      }
      if (rpc === "create_draft_product" && input.p_slug !== own_drafts.get(input.p_id)) {
        return reply(response, 403, { message: "Test taslağı işareti eksik." });
      }
      writes++;
    }

    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (
        typeof value === "string" &&
        !["host", "connection", "content-length", "accept-encoding"].includes(name)
      ) {
        headers.set(name, value);
      }
    }
    const upstream = await fetch(url, { method, headers, body, redirect: "manual" });
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (verifies_user && upstream.ok) {
      if (JSON.parse(bytes.toString()).id !== account.user_id) {
        return reply(response, 403, { message: "Beklenen sentetik test hesabı doğrulanamadı." });
      }
      verified_authorization = authorization;
    }
    for (const [name, value] of upstream.headers) {
      if (
        !["content-length", "content-encoding", "transfer-encoding", "connection"].includes(name)
      ) {
        response.setHeader(name, value);
      }
    }
    response.statusCode = upstream.status;
    response.end(bytes);
  }

  const relay_server = createServer((request, response) => {
    void relay(request, response).catch(() => {
      if (!response.headersSent)
        reply(response, 502, { message: "Yerel test aktarımı başarısız." });
      else response.end();
    });
  });

  async function stop() {
    if (app && app.exitCode === null && app.signalCode === null) {
      const stopped = once(app, "exit");
      app.kill();
      await stopped;
    }
    await close(relay_server);
    // Yalnız fixture'ın mkdtemp ile açtığı proje kopyası.
    const target = resolve(root);
    if (
      dirname(target) !== resolve(tmpdir()) ||
      !basename(target).startsWith("marketplace-t015-e2e-")
    ) {
      throw new Error("T-015 geçici test yolu doğrulanamadı.");
    }
    await rm(target, { recursive: true, force: true });
  }

  let app_origin = "";
  try {
    await isolated_project(root, automatic);
    const relay_port = await listen(relay_server);
    const reservation = createServer();
    const port = await listen(reservation);
    await close(reservation);
    app_origin = `http://127.0.0.1:${port}`;
    const child = spawn(
      process.execPath,
      [
        resolve("node_modules/next/dist/bin/next"),
        "dev",
        "--webpack",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      {
        cwd: root,
        env: {
          PATH: process.env.PATH,
          NODE_ENV: "development",
          NEXT_TELEMETRY_DISABLED: "1",
          NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${relay_port}`,
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
        },
        stdio: "ignore",
      },
    );
    app = child;
    for (let attempt = 0; ; attempt++) {
      if (child.exitCode !== null || attempt === 120)
        throw new Error("T-015 test sunucusu başlamadı.");
      const result = await fetch(app_origin, { redirect: "manual" }).catch(() => undefined);
      if (result?.ok) {
        await result.body?.cancel();
        break;
      }
      await result?.body?.cancel();
      await delay(250);
    }
  } catch (error) {
    await stop();
    throw error;
  }

  async function sign_in(page: Page) {
    await page.goto(`${app_origin}/login`);
    await expect(page.getByLabel("E-posta")).toBeVisible();
    await expect(page.getByLabel("Şifre")).toBeVisible();
    // Playwright fill adımlarının hata çıktısında alan değerlerini göstermesini önler.
    await page.evaluate(
      ({ email, password }) => {
        const email_input = document.querySelector<HTMLInputElement>('input[name="email"]');
        const password_input = document.querySelector<HTMLInputElement>('input[name="password"]');
        if (!email_input || !password_input) throw new Error("Giriş alanları bulunamadı.");
        email_input.value = email;
        password_input.value = password;
      },
      { email: account.email, password: account.password },
    );
    await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
    await page.waitForURL(`${app_origin}/products`);
    await page.waitForLoadState("networkidle");
  }

  async function create_draft(page: Page) {
    await page.goto(`${app_origin}/products/new`);
    const field = page.locator('input[name="product_id"]');
    await expect(product_name(page)).toBeVisible();
    const id = await field.inputValue();
    if (!uuid.test(id)) throw new Error("Sentetik taslak kimliği alınamadı.");
    const marker = `t015-e2e-${randomUUID()}`;
    own_drafts.set(id, marker);
    await slug(page).fill(marker);
    await product_name(page).fill(marker);
    await page.getByRole("button", { name: "Taslak Kaydet" }).click();
    await page.waitForURL(`${app_origin}/products/${id}`);
    await expect(product_name(page)).toHaveValue(marker);
    await page.waitForLoadState("networkidle");
    return { id, marker };
  }

  async function cleanup(browser: Browser) {
    permitted_auth_reads = undefined;
    if (own_drafts.size === 0) return;
    const context = await browser.newContext();
    const failed: string[] = [];
    try {
      const page = await context.newPage();
      await sign_in(page);
      for (const [id, marker] of own_drafts) {
        try {
          const result = await page.goto(`${app_origin}/products/${id}`);
          if (result?.status() === 404) continue;
          await expect(slug(page)).toHaveValue(marker);
          await page.getByRole("button", { name: "Sil", exact: true }).click();
          await page.getByRole("button", { name: "Taslağı sil", exact: true }).click();
          await page.waitForURL(`${app_origin}/products?deleted=1`);
        } catch {
          failed.push(id);
        }
      }
    } catch {
      throw new Error(`Sentetik kayıtlar temizlenemedi: ${[...own_drafts.keys()].join(", ")}`);
    } finally {
      await context.close();
    }
    if (failed.length) throw new Error(`Sentetik taslaklar temizlenemedi: ${failed.join(", ")}`);
  }

  return {
    origin: app_origin,
    sign_in,
    create_draft,
    cleanup,
    stop,
    writes: () => writes,
    expiry_reached: () => expiry_reached,
    expire_after_auth_reads(count = 1) {
      if (token_subject(verified_authorization) !== account.user_id) {
        throw new Error("Sentetik oturum doğrulanmadan hata enjekte edilemez.");
      }
      expiry_reached = false;
      permitted_auth_reads = count;
    },
  };
}
