import { describe, expect, it } from "vitest";
import { toVideoEmbedUrl } from "./video-embed";

describe("toVideoEmbedUrl (AC-3.2.1-02)", () => {
  it.each([
    [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ],
    ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://www.loom.com/share/0123456789abcdef", "https://www.loom.com/embed/0123456789abcdef"],
  ])("%s → %s", (input, embed) => {
    expect(toVideoEmbedUrl(input)).toBe(embed);
  });

  it.each([
    null,
    undefined,
    "",
    "javascript:alert(1)",
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ%22%3E",
    "https://vimeo.com/123456",
  ])("%s → null", (input) => {
    expect(toVideoEmbedUrl(input)).toBeNull();
  });
});
