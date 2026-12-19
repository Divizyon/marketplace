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
    // T-157: Vimeo, izleme kapalı oynatıcıyla.
    ["https://vimeo.com/123456", "https://player.vimeo.com/video/123456?dnt=1"],
    ["https://www.vimeo.com/123456", "https://player.vimeo.com/video/123456?dnt=1"],
    ["https://player.vimeo.com/video/123456", "https://player.vimeo.com/video/123456?dnt=1"],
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
    "https://www.dailymotion.com/video/x7tgad0",
    "https://vimeo.com/kanal",
    // Liste dışı (gizlilik anahtarlı) Vimeo DB biçimine uymaz (divizyon-veri T-157).
    "https://vimeo.com/123456/abcdef1234",
    "https://player.vimeo.com/video/123456?h=abcdef1234",
  ])("%s → null", (input) => {
    expect(toVideoEmbedUrl(input)).toBeNull();
  });
});
