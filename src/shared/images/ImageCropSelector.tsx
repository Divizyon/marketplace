"use client";

import { useRef, useState, type CSSProperties } from "react";
import Cropper, { type Area, type MediaSize } from "react-easy-crop";
import form from "@/shared/ui/form.module.css";
import layout from "@/shared/ui/layout.module.css";
import styles from "./ImageCropSelector.module.css";
import { widest_crop } from "./rules";
import type { CropArea, CropRule, ImageSize } from "./types";

/**
 * Verilen oranda alan seçimi (AC-1.2.1-02 · Tech Lead kararı 5 Ara: `react-easy-crop`).
 * Görsel tarayıcıda KIRPILMAZ: bileşen yalnızca seçilen alanı orijinal görselin pikselleriyle
 * (`croppedAreaPixels`, EXIF yönü uygulanmış) bildirir; kırpmayı sunucu `sharp` ile yapar.
 *
 * Sarmalayıcıdır: dışarıya yalnızca `CropArea` ve görsel boyutu verir. UI kütüphanesi seçilince
 * kırpma arayüzü bu bileşenin içinde değişir, çağıranlar etkilenmez.
 */
export function ImageCropSelector({
  src,
  rule,
  help,
  test_id,
  onChange,
}: {
  /** Seçilen dosyanın object URL'i. */
  src: string;
  rule: CropRule;
  help: string;
  test_id?: string;
  /** Alan her değiştiğinde (sürükleme/yakınlaştırma bitince) çağrılır. */
  onChange: (area: CropArea, image: ImageSize) => void;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [image, setImage] = useState<ImageSize | null>(null);
  // Cropper ilk alanı onMediaLoaded'dan hemen sonra, aynı olay döngüsünde bildirir; state o an
  // henüz güncellenmemiş olur. Boyut bu yüzden ref'te de tutulur.
  const imageRef = useRef<ImageSize | null>(null);
  const maxZoom = image ? max_zoom_for(rule, image) : 1;

  return (
    <div className={layout.stack_tight}>
      <div
        className={rule.aspect.width === rule.aspect.height ? styles.square : styles.cropper}
        style={{ "--crop-aspect": `${rule.aspect.width} / ${rule.aspect.height}` } as CSSProperties}
        data-testid={test_id}
      >
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          maxZoom={maxZoom}
          aspect={rule.aspect.width / rule.aspect.height}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onMediaLoaded={(media: MediaSize) => {
            const size = { width: media.naturalWidth, height: media.naturalHeight };
            imageRef.current = size;
            setImage(size);
          }}
          onCropComplete={(_: Area, pixels: Area) => {
            const size = imageRef.current;
            if (size) onChange(to_crop_area(pixels, size), size);
          }}
        />
      </div>
      <label className={styles.zoom}>
        <span className={form.label}>Yakınlaştır</span>
        <input
          type="range"
          min={1}
          max={maxZoom}
          step={0.01}
          value={zoom}
          disabled={maxZoom <= 1}
          className={styles.range}
          onChange={(e) => setZoom(Number(e.target.value))}
        />
      </label>
      <p className={form.help}>{help}</p>
    </div>
  );
}

/**
 * Yakınlaştırma üst sınırı: seçilen alan kuralın en küçük genişliğinin altına inmesin.
 * Yakınlaştırma 1'de alan görsele sığan en büyük alandır; yakınlaştırdıkça aynı oranda küçülür.
 */
export function max_zoom_for(rule: CropRule, image: ImageSize): number {
  return Math.max(1, widest_crop(rule, image) / rule.min_size.width);
}

/** Tam piksele yuvarlar ve görselin sınırlarına sıkıştırır (yuvarlama taşırmasın). */
export function to_crop_area(pixels: Area, image: ImageSize): CropArea {
  const x = clamp(Math.round(pixels.x), 0, image.width - 1);
  const y = clamp(Math.round(pixels.y), 0, image.height - 1);
  return {
    x,
    y,
    width: clamp(Math.round(pixels.width), 1, image.width - x),
    height: clamp(Math.round(pixels.height), 1, image.height - y),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
