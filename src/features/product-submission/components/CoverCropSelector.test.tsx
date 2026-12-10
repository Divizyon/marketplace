import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CoverCropSelector, maxZoomFor, toCropArea } from "./CoverCropSelector";

describe("CoverCropSelector", () => {
  it("react-easy-crop React 19 ile render olur; görsel tarayıcıda kırpılmaz (canvas yok)", () => {
    const { container } = render(<CoverCropSelector src="blob:sentetik" onChange={vi.fn()} />);
    expect(screen.getByTestId("cover-cropper")).toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute("src", "blob:sentetik");
    expect(container.querySelector("canvas")).toBeNull();
    // Görsel yüklenene kadar boyut bilinmez; yakınlaştırma kapalı.
    expect(screen.getByLabelText("Yakınlaştır")).toBeDisabled();
  });
});

describe("maxZoomFor", () => {
  it("alan 1280 px genişliğin altına inmeyecek kadar yakınlaştırmaya izin verir", () => {
    expect(maxZoomFor({ width: 2560, height: 1440 })).toBe(2);
    expect(maxZoomFor({ width: 2560, height: 720 })).toBe(1); // yükseklik sınırlıyor
    expect(maxZoomFor({ width: 1000, height: 1000 })).toBe(1); // zaten küçük
  });
});

describe("toCropArea", () => {
  it("tam piksele yuvarlar ve görselin sınırına sıkıştırır", () => {
    expect(
      toCropArea(
        { x: 640.4, y: 360.6, width: 1280.3, height: 720.2 },
        { width: 1920, height: 1080 },
      ),
    ).toEqual({ x: 640, y: 361, width: 1280, height: 719 });
    expect(
      toCropArea({ x: -0.4, y: 0, width: 1920.6, height: 1080 }, { width: 1920, height: 1080 }),
    ).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  });
});
