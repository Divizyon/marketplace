import {
  Blocks,
  BookOpen,
  Bot,
  BriefcaseBusiness,
  Box,
  Bus,
  Brush,
  Camera,
  CircleEllipsis,
  Clapperboard,
  Code2,
  Cpu,
  Gamepad2,
  Globe,
  GraduationCap,
  HeartPulse,
  Images,
  Landmark,
  Leaf,
  Megaphone,
  Music,
  Newspaper,
  Palette,
  PenTool,
  Rotate3d,
  Smartphone,
  Sparkles,
  Store,
  Users,
  Video,
  Wallet,
  WandSparkles,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { createElement } from "react";
import styles from "./tone.module.css";

/** Ada göre sabit ton (0-5): aynı ürün ya da kategori her yerde aynı renkte görünür. */
export function toneOf(key: string): number {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 6;
}

export function initialOf(name: string): string {
  return name.trim().charAt(0).toLocaleUpperCase("tr-TR") || "?";
}

// Kategori adındaki kelimelere göre ikon; eşleşmeyen kategori baş harfiyle çizilir. Anahtar bir
// kelimenin başıyla eşleşir ("mobil" → "Mobil uygulama", ama "otomobil" değil).
// Sıra önemli: daha özel kelime önce ("yapay zeka" "yazılım"dan önce).
const ICONS: [string, LucideIcon][] = [
  ["yapay", Bot],
  ["blockchain", Blocks],
  ["blokzincir", Blocks],
  ["web", Globe],
  ["mobil", Smartphone],
  ["araç", Wrench],
  ["kütüphane", Wrench],
  ["diğer", CircleEllipsis],
  // Birim kategorileri (T-145): "2D/3D animasyon" "animasyon"dan, "Sosyal medya" "medya"dan önce.
  ["2d", PenTool],
  ["3d", Box],
  ["hareketli", WandSparkles],
  ["stop", Images],
  ["interaktif", Rotate3d],
  ["animasyon", Sparkles],
  ["sosyal", Users],
  ["medya", Clapperboard],
  ["film", Clapperboard],
  ["video", Video],
  ["fotoğraf", Camera],
  ["oyun", Gamepad2],
  ["yazılım", Code2],
  ["donanım", Cpu],
  ["iot", Cpu],
  ["tasarım", Palette],
  ["grafik", Brush],
  ["illüstrasyon", Brush],
  ["müzik", Music],
  ["ses", Music],
  ["eğitim", GraduationCap],
  ["sağlık", HeartPulse],
  ["çevre", Leaf],
  ["tarım", Leaf],
  ["finans", Wallet],
  ["ticaret", Store],
  ["pazarlama", Megaphone],
  ["haber", Newspaper],
  ["yayın", Newspaper],
  ["topluluk", Users],
  ["ulaşım", Bus],
  ["enerji", Zap],
  ["kültür", BookOpen],
  ["kitap", BookOpen],
  ["istihdam", BriefcaseBusiness],
  ["kariyer", BriefcaseBusiness],
  ["kamu", Landmark],
  ["belediye", Landmark],
];

export function categoryIcon(label: string): LucideIcon | null {
  const words = label.toLocaleLowerCase("tr-TR").split(/[^\p{L}\p{N}]+/u);
  return ICONS.find(([key]) => words.some((word) => word.startsWith(key)))?.[1] ?? null;
}

/** Kategori karesi: kategoriye özgü tonda ikon (yoksa baş harf). Yanında ad yazdığı için süstür. */
export function CategoryGlyph({ label, className }: { label: string; className?: string }) {
  const icon = categoryIcon(label);
  return (
    <span
      aria-hidden
      data-tone={toneOf(label)}
      className={[styles.tone, styles.glyph, className].filter(Boolean).join(" ")}
    >
      {icon
        ? createElement(icon, { className: styles.glyph_icon, strokeWidth: 2.2 })
        : initialOf(label)}
    </span>
  );
}
