import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ROBOT_COLORS, ROBOT_FORM_COUNT, robot_variant } from "./robot-avatar";
import { RobotAvatar } from "./RobotAvatar";

// Sentetik kimlikler (repo public, gerçek kişi verisi kullanılmaz).
const IDS = Array.from(
  { length: 200 },
  (_, i) => `00000000-0000-4000-8000-${i.toString(16).padStart(12, "0")}`,
);
const ID = "0a1b2c3d-0000-4000-8000-00000000abcd";

describe("robot_variant (T-197)", () => {
  it("aynı kimlik aynı robotu verir, büyük/küçük harf fark etmez", () => {
    expect(robot_variant(ID)).toEqual(robot_variant(ID));
    expect(robot_variant(ID.toUpperCase())).toEqual(robot_variant(ID));
  });

  it("renk ve biçim aralıktadır, kimlikler robotlara dağılır", () => {
    const variants = IDS.map(robot_variant);
    for (const { color, form } of variants) {
      expect(ROBOT_COLORS).toContain(color);
      expect(Number.isInteger(form)).toBe(true);
      expect(form).toBeGreaterThanOrEqual(0);
      expect(form).toBeLessThan(ROBOT_FORM_COUNT);
    }
    expect(new Set(variants.map(({ color }) => color)).size).toBeGreaterThan(1);
    expect(new Set(variants.map(({ form }) => form)).size).toBeGreaterThan(1);
  });
});

describe("RobotAvatar (T-197)", () => {
  it("süs olarak çizilir ve rengi kimlikten gelir", () => {
    const { container } = render(<RobotAvatar user_id={ID} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(svg?.style.getPropertyValue("--robot-color")).toBe(robot_variant(ID).color);
  });

  it("aynı kimlik aynı çizimi verir", () => {
    const first = render(<RobotAvatar user_id={ID} />).container.innerHTML;
    const second = render(<RobotAvatar user_id={ID.toUpperCase()} />).container.innerHTML;
    expect(second).toBe(first);
  });
});
