"use client";

import { useRef, useState } from "react";
import Cropper, { type Area, type MediaSize } from "react-easy-crop";
import { COVER_ASPECT, COVER_MIN_SIZE } from "../image-rules";
import type { CropArea, ImageSize } from "../image-types";
import form from "@/shared/ui/form.module.css";
import layout from "@/shared/ui/layout.module.css";
import styles from "./CoverCropSelector.module.css";

/**
 * Kapak için 16:9 alan seçimi (AC-1.2.1-02 · Tech Lead kararı 5 Ara: `react-easy-crop`).
 * Görsel tarayıcıda KIRPILMAZ: bileşen yalnızca seçilen alanı orijinal görselin pikselleriyle
 * (`croppedAreaPixels`, EXIF yönü uygulanmış) bildirir; kırpmayı sunucu `sharp` ile yapar.
 *
 * Sarmalayıcıdır: dışarıya yalnızca `CropArea` ve görsel boyutu verir. UI kütüphanesi seçilince
 * kırpma arayüzü bu bileşenin içinde değişir, çağıranlar etkilenmez.
 */
export function CoverCropSelector({
  src,
  onChange,
}: {
  /** Seçilen dosyanın object URL'i. */
  src: string;
  /** Alan her değiştiğinde (sürükleme/yakınlaştırma bitince) çağrılır. */
  onChange: (area: CropArea, image: ImageSize) => void;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [image, setImage] = useState<ImageSize | null>(null);
  // Cropper ilk alanı onMediaLoaded'dan hemen sonra, aynı olay döngüsünde bildirir; state o an
  // henüz güncellenmemiş olur. Boyut bu yüzden ref'te de tutulur.
  const imageRef = useRef<ImageSize | null>(null);
  const maxZoom = image ? maxZoomFor(image) : 1;

  return (
    <div className={layout.stack_tight}>
      <div className={styles.cropper} data-testid="cover-cropper">
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          maxZoom={maxZoom}
          aspect={COVER_ASPECT.width / COVER_ASPECT.height}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onMediaLoaded={(media: MediaSize) => {
            const size = { width: media.naturalWidth, height: media.naturalHeight };
            imageRef.current = size;
            setImage(size);
          }}
          onCropComplete={(_: Area, pixels: Area) => {
            const size = imageRef.current;
            if (size) onChange(toCropArea(pixels, size), size);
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
      <p className={form.help}>Alanı sürükleyerek kapakta görünecek 16:9 bölümü seçin.</p>
    </div>
  );
}

/**
 * Yakınlaştırma üst sınırı: seçilen alan 1280 px genişliğin altına inmesin. Yakınlaştırma 1'de alan
 * görsele sığan en büyük 16:9 dikdörtgendir; yakınlaştırdıkça aynı oranda küçülür.
 */
export function maxZoomFor(image: ImageSize): number {
  const fullWidth = Math.min(
    image.width,
    (image.height * COVER_ASPECT.width) / COVER_ASPECT.height,
  );
  return Math.max(1, fullWidth / COVER_MIN_SIZE.width);
}

/** Tam piksele yuvarlar ve görselin sınırlarına sıkıştırır (yuvarlama taşırmasın). */
export function toCropArea(pixels: Area, image: ImageSize): CropArea {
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
