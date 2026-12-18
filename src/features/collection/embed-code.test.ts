import { describe, expect, it } from "vitest";
import { embed_code, escape_html, read_embed_theme } from "./embed-code";

const URL = "https://marketplace.divizyon.dev/embed/collections/saglik-1a2b3c4d";

describe("embed_code (US-8.2.3)", () => {
  it("seçilen temayı taşır; betik ve form çalıştırmayan çerçeve üretir", () => {
    const frame = document.createElement("div");
    frame.innerHTML = embed_code(URL, "Sağlık", "dark");
    const iframe = frame.querySelector("iframe");
    expect(iframe).toHaveAttribute("src", `${URL}?theme=dark`);
    expect(iframe).toHaveAttribute("title", "Sağlık");
    expect(iframe).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(iframe?.getAttribute("sandbox")).toBe("allow-popups allow-popups-to-escape-sandbox");
  });

  it("başlıktaki HTML öznitelikten taşmaz", () => {
    const frame = document.createElement("div");
    frame.innerHTML = embed_code(URL, `"><script>x</script>`, "light");
    expect(frame.querySelector("script")).toBeNull();
    expect(frame.querySelector("iframe")).toHaveAttribute("title", `"><script>x</script>`);
  });
});

it("bilinmeyen tema açık temadır", () => {
  expect(read_embed_theme("dark")).toBe("dark");
  for (const value of [null, "", "DARK", "x"]) expect(read_embed_theme(value)).toBe("light");
});

it("escape_html beş özel karakteri de kaçırır", () => {
  expect(escape_html(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
});
