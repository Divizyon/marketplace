import { describe, expect, it } from "vitest";
import { participantProfilePath } from "./paths";

describe("participantProfilePath", () => {
  it("profil adresini user_id ile kurar", () => {
    expect(participantProfilePath("00000000-0000-4000-8000-0000000000aa")).toBe(
      "/participants/00000000-0000-4000-8000-0000000000aa",
    );
  });

  it("adres dışı karakterleri kodlar", () => {
    expect(participantProfilePath("a/b?c")).toBe("/participants/a%2Fb%3Fc");
  });
});
