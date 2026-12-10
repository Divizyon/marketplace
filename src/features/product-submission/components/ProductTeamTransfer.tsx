"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { transferProductOwnership } from "../team-actions";
import { TEAM_FIELDS } from "../team-schemas";
import type { ProductTeamMember, TeamActionState } from "../team-types";
import { memberDisplayName } from "./ProductTeamMemberRow";

const INITIAL_STATE: TeamActionState = {};
const NETWORK_ERROR = "Sahiplik devredilemedi, bağlantınızı kontrol edip tekrar deneyin.";

/** Ekip sayfasındaki devir bölümünün çapası; sahibin ayrılma bilgisi buraya bağlanır (AC-1.7.2-01). */
export const TRANSFER_SECTION_ID = "sahiplik-devri";

/**
 * Sahiplik devri (T-017 · US-1.7.2). Ürün Sahibi, ekipteki başka bir üyeyi seçer ve onay penceresinde
 * yeni sahibin adını görerek devreder (AC-1.7.2-01). Görünürlük yalnızca ekrandır; yetkiyi action
 * lib/auth ile ayrıca kontrol eder.
 *
 * Bileşen sahip olmayan için de aynı yerde çizilir: devir başarılı olunca sayfa yeni sahibe göre
 * yenilenir ve sayfayı açan artık sahip değildir. Bileşen yerinde kaldığı için durumu korunur ve
 * başarı mesajı gösterilebilir.
 */
export function ProductTeamTransfer({
  productId,
  members,
  isOwner,
}: {
  productId: string;
  members: ProductTeamMember[];
  isOwner: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    async (prev: TeamActionState, formData: FormData): Promise<TeamActionState> => {
      // Bağlantı koparsa action hata fırlatır; genel hata sayfası yerine burada bilgi verilir (AC-1.7.2-04).
      try {
        return await transferProductOwnership(productId, prev, formData);
      } catch {
        return { error: NETWORK_ERROR };
      }
    },
    INITIAL_STATE,
  );
  const [selected, setSelected] = useState("");

  if (!isOwner) {
    return state.success ? (
      <p role="status" className="muted">
        Sahiplik devredildi. Artık ürün ekibinde normal üyesiniz.
      </p>
    ) : null;
  }

  const candidates = members.filter((m) => !m.is_owner);
  const userError = state.fieldErrors?.user_id;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const target = candidates.find((m) => m.user_id === formData.get(TEAM_FIELDS.userId));
    // Seçim yoksa onay sorulmaz; sunucu alan hatası döner.
    if (
      target &&
      !window.confirm(
        `Ürün sahipliği ${memberDisplayName(target)} adlı üyeye devredilsin mi? Devirden sonra üye ` +
          "ekleme ve çıkarma, taslak silme ve sahiplik devri yetkileri ona geçer; siz ekipte normal " +
          "üye olarak kalırsınız.",
      )
    ) {
      return;
    }
    startTransition(() => formAction(formData));
  }

  return (
    <section id={TRANSFER_SECTION_ID} className="stack" style={{ maxWidth: "40rem" }}>
      <h2>Sahiplik devri</h2>
      {candidates.length === 0 ? (
        <p className="muted">
          Sahipliği devredebileceğiniz başka bir ekip üyesi yok. Önce ekibe üye ekleyin.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="stack" noValidate>
          <p className="muted">
            Devirden sonra Ürün Sahibi yetkileri yeni sahibe geçer. Ürünün durumu ve bilgileri
            değişmez.
          </p>
          {state.error ? <ErrorMessage message={state.error} /> : null}
          <div className="field">
            <label htmlFor="team-new-owner">Yeni Ürün Sahibi</label>
            <select
              id="team-new-owner"
              name={TEAM_FIELDS.userId}
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              aria-invalid={userError ? true : undefined}
              aria-describedby={userError ? "team-new-owner-error" : undefined}
              required
            >
              <option value="" disabled>
                Üye seçin
              </option>
              {candidates.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {memberDisplayName(m)}
                </option>
              ))}
            </select>
            {userError ? (
              <span id="team-new-owner-error" className="field-error">
                {userError}
              </span>
            ) : null}
          </div>
          <button type="submit" disabled={pending}>
            {pending ? "Devrediliyor…" : "Sahipliği devret"}
          </button>
        </form>
      )}
    </section>
  );
}
