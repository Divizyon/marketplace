import { describe, expect, it } from "vitest";
import { formatActorName, UNKNOWN_ACTOR_LABEL } from "./actor";

describe("formatActorName", () => {
  it("normal kişi adını kenar boşluklarını temizleyerek döner", () => {
    expect(formatActorName("Ayşe Yılmaz", false)).toBe("Ayşe Yılmaz");
    expect(formatActorName("  Emine Küçcük  ")).toBe("Emine Küçcük");
  });

  it("actor_name null, undefined, boş veya yalnızca boşluksa yedek adı döner", () => {
    expect(formatActorName(null, false)).toBe(UNKNOWN_ACTOR_LABEL);
    expect(formatActorName(undefined, false)).toBe(UNKNOWN_ACTOR_LABEL);
    expect(formatActorName("", false)).toBe(UNKNOWN_ACTOR_LABEL);
    expect(formatActorName("   ", false)).toBe(UNKNOWN_ACTOR_LABEL);
  });

  it("maskeli kayıtta RPC'nin döndürdüğü metni sabit yazmadan korur", () => {
    expect(formatActorName("RPC Maskeli Etiketi", true)).toBe("RPC Maskeli Etiketi");
    expect(formatActorName("  Program Ekibi  ", true)).toBe("Program Ekibi");
  });

  it("maskeli kayıtta actor_name boşsa yedek adı döner", () => {
    expect(formatActorName(null, true)).toBe(UNKNOWN_ACTOR_LABEL);
    expect(formatActorName("", true)).toBe(UNKNOWN_ACTOR_LABEL);
    expect(formatActorName("   ", true)).toBe(UNKNOWN_ACTOR_LABEL);
  });
});
