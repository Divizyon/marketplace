// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SelectionUnavailablePage from "./page";

async function html(kind?: string) {
  const stream = await renderToReadableStream(
    <SelectionUnavailablePage searchParams={Promise.resolve({ kind })} />,
  );
  await stream.allReady;
  return new Response(stream).text();
}

describe("/selections/unavailable", () => {
  it("varsayılan: erişime kapalı", async () => {
    expect(await html()).toContain("Bu seçki şu anda erişime kapalı");
  });

  it("kind=product: Sayfa bulunamadı; diğer değerler yok sayılır", async () => {
    expect(await html("product")).toContain("Sayfa bulunamadı");
    expect(await html("not_found")).toContain("Bu seçki şu anda erişime kapalı");
  });
});
