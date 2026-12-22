import { describe, expect, it } from "vitest";
import { is_light } from "./cover-ink";

const pixels = (...rgba: number[][]) => new Uint8ClampedArray(rgba.flat());

describe("is_light", () => {
  it("beyaz kapakta koyu, siyah kapakta beyaz yazı seçtirir", () => {
    expect(is_light(pixels([255, 255, 255, 255]))).toBe(true);
    expect(is_light(pixels([0, 0, 0, 255]))).toBe(false);
  });

  it("ortalamaya bakar: tek koyu piksel açık kapağı değiştirmez", () => {
    const white = [255, 255, 255, 255];
    expect(is_light(pixels(white, white, white, [0, 0, 0, 255]))).toBe(true);
  });

  it("saydam pikselleri saymaz", () => {
    expect(is_light(pixels([255, 255, 255, 0], [0, 0, 0, 255]))).toBe(false);
    expect(is_light(pixels([255, 255, 255, 0]))).toBe(false);
  });
});
