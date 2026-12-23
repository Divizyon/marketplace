import { describe, expect, it } from "vitest";
import { firstNameOf } from "./account";

describe("Hesap adı", () => {
  it("karşılama yalnız ilk adı kullanır", () => {
    expect(firstNameOf("Ayşe Nur Kaya")).toBe("Ayşe");
    expect(firstNameOf(null)).toBeNull();
    expect(firstNameOf(" ")).toBeNull();
  });
});
