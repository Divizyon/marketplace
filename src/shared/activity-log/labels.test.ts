import { describe, expect, it } from "vitest";
import {
  ACTIVITY_ACTION_LABELS,
  UNKNOWN_ACTION_LABEL,
  getActionLabel,
  getFieldLabel,
  getMaturityLabel,
  getStatusLabel,
} from "./labels";

const ALL_DB_ACTIONS = [
  "created",
  "submitted",
  "withdrawn",
  "published",
  "rejected",
  "unpublished",
  "archived",
  "unarchived",
  "deleted",
  "revision_submitted",
  "revision_withdrawn",
  "revision_approved",
  "revision_rejected",
  "maturity_changed",
  "member_role_changed",
  "past_period_changed",
  "team_changed",
  "sprint_changed",
  "period_changed",
  "product_updated",
  "editors_pick_changed",
  "member_added",
  "member_removed",
  "member_left",
  "ownership_transferred",
  "ownership_transfer_reverted",
  "guest_member_added",
  "guest_member_updated",
  "guest_member_removed",
  "guest_member_visibility_changed",
] as const;

describe("activity-log Türkçe etiketleri", () => {
  it("activity_log_action_check içindeki 30 işlemin tamamı Türkçe etikete sahiptir", () => {
    for (const action of ALL_DB_ACTIONS) {
      const label = ACTIVITY_ACTION_LABELS[action];
      expect(label, `${action} için etiket eksik`).toBeTruthy();
      expect(label).not.toBe(action);
      expect(label).not.toContain("_");
    }
  });

  it("tanımsız işlem ve alan kodlarında ham anahtar göstermez", () => {
    expect(getActionLabel("unknown_future_action")).toBe(UNKNOWN_ACTION_LABEL);
    expect(getFieldLabel("unknown_future_field")).toBe("Alan");
  });

  it("durum ve olgunluk kodlarını Türkçe etikete çevirir", () => {
    expect(getStatusLabel("unpublished")).toBe("Yayından Kaldırıldı");
    expect(getMaturityLabel("live")).toBe("Yayında");
  });
});
