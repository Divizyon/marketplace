import { requireUser } from "@/lib/auth/session";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { setProfileVisibilityAction } from "../actions";
import { PROFILE_SETTINGS_PATH } from "../paths";
import { getProfileVisibility } from "../queries";
import { ProfileVisibilityForm } from "./ProfileVisibilityForm";

/**
 * Profil ayarlarının görünürlük bölümü (T-109). Oturum burada da doğrulanır (proxy'ye tek başına
 * güvenilmez); veri kullanıcının oturumuyla okunur. Bölüm bazında Göster/Gizle T-110'da.
 */
export async function ProfileVisibilitySection() {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const result = await getProfileVisibility(user.id);
  if (!result.ok) return <ErrorMessage message={result.error} />;

  return (
    <section aria-labelledby="profile-visibility-title">
      <h2 id="profile-visibility-title">Görünürlük</h2>
      <ProfileVisibilityForm data={result.data} action={setProfileVisibilityAction} />
    </section>
  );
}
