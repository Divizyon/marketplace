import { requireUser } from "@/lib/auth/session";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import {
  setProductHiddenAction,
  setProfileSectionAction,
  setProfileVisibilityAction,
} from "../actions";
import { PROFILE_SETTINGS_PATH } from "../paths";
import { getProfileSettings } from "../queries";
import { ProductPrivacyForm } from "./ProductPrivacyForm";
import { ProfileSectionsForm } from "./ProfileSectionsForm";
import { ProfileVisibilityForm } from "./ProfileVisibilityForm";

/**
 * Profil ayarlarının görünürlük (T-109) ve gizlilik (T-110) bölümleri. Oturum burada da doğrulanır
 * (proxy'ye tek başına güvenilmez); veri bir kez, kullanıcının oturumuyla okunur.
 */
export async function ProfileVisibilitySection() {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const result = await getProfileSettings(user.id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  const { visibility, privacy } = result.data;

  return (
    <div className={layout.stack_loose}>
      <section aria-labelledby="profile-visibility-title" className={layout.stack}>
        <h2 id="profile-visibility-title">Görünürlük</h2>
        <ProfileVisibilityForm data={visibility} action={setProfileVisibilityAction} />
      </section>

      <section aria-labelledby="profile-sections-title" className={layout.stack}>
        <div className={layout.stack_tight}>
          <h2 id="profile-sections-title">Profil bölümleri</h2>
          <p className={layout.muted}>
            Profilin herkese açıkken hangi bölümlerin görüneceğini seç. Gizlediğin bölüm profilinde
            hiç görünmez.
          </p>
        </div>
        <ProfileSectionsForm sections={privacy.sections} action={setProfileSectionAction} />
      </section>

      <section aria-labelledby="profile-products-title" className={layout.stack}>
        <h2 id="profile-products-title">Ürünlerde adın</h2>
        <ProductPrivacyForm products={privacy.products} action={setProductHiddenAction} />
      </section>
    </div>
  );
}
