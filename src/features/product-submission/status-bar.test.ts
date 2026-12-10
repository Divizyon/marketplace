import { describe, expect, it } from "vitest";
import {
  isRejectionStale,
  isSideStatus,
  MAIN_FLOW,
  rejectionActorLabel,
  stageState,
} from "./status-bar";

describe("rejectionActorLabel (AC-2.3.2-03)", () => {
  it("ad yoksa (bugünkü sorgu ad okumaz) 'Program Ekibi'", () => {
    const actor_id = "00000000-0000-4000-8000-0000000000bb";
    expect(rejectionActorLabel({ actor_id })).toBe("Program Ekibi");
    expect(rejectionActorLabel({ actor_id, actor_name: "  " })).toBe("Program Ekibi");
  });

  it("ad sözleşmesi gelince ad tek noktadan gösterilir", () => {
    expect(rejectionActorLabel({ actor_id: "x", actor_name: "Ayşe Yılmaz" })).toBe("Ayşe Yılmaz");
  });
});

describe("stageState", () => {
  it("ana akışta geçilen aşama done, mevcut active, gelecek upcoming", () => {
    expect(MAIN_FLOW.map((s) => stageState("pending_review", s))).toEqual([
      "done",
      "active",
      "upcoming",
    ]);
    expect(MAIN_FLOW.map((s) => stageState("draft", s))).toEqual([
      "active",
      "upcoming",
      "upcoming",
    ]);
    expect(MAIN_FLOW.map((s) => stageState("published", s))).toEqual(["done", "done", "active"]);
  });

  it("yan durumda (kaldırıldı, arşivlendi) aktif aşama yoktur", () => {
    for (const status of ["unpublished", "archived"] as const) {
      expect(MAIN_FLOW.map((s) => stageState(status, s))).toEqual(["done", "done", "done"]);
    }
  });
});

describe("isSideStatus", () => {
  it("yalnızca unpublished ve archived yan durumdur", () => {
    expect(isSideStatus("unpublished")).toBe(true);
    expect(isSideStatus("archived")).toBe(true);
    expect(isSideStatus("draft")).toBe(false);
    expect(isSideStatus("published")).toBe(false);
  });
});

describe("isRejectionStale", () => {
  const REJECTED = "2026-12-03T10:00:00+00:00";
  it("ret sonrası onaylanmış revizyon varsa ret bayattır", () => {
    expect(isRejectionStale(REJECTED, "2026-12-04T10:00:00+00:00")).toBe(true);
  });
  it("onay retten eskiyse ya da hiç yoksa ret geçerlidir", () => {
    expect(isRejectionStale(REJECTED, "2026-12-02T10:00:00+00:00")).toBe(false);
    expect(isRejectionStale(REJECTED, null)).toBe(false);
  });
  it("ret zamanı bilinmiyorsa bayat sayılmaz", () => {
    expect(isRejectionStale(null, "2026-12-04T10:00:00+00:00")).toBe(false);
  });
});
