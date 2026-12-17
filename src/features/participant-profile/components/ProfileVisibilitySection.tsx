import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import {
  setFeaturedProductsAction,
  setProductHiddenAction,
  setProfileSectionAction,
  setProfileVisibilityAction,
} from "../actions";
import { participantProfilePath, PROFILE_SETTINGS_PATH } from "../paths";
import { getProfileSettings } from "../queries";
import {
  blockContactSenderAction,
  setContactRequestsEnabledAction,
  unblockContactSenderAction,
} from "../contact/actions";
import { ContactInboxSection } from "../contact/components/ContactInboxSection";
import { ContactSettingsForm } from "../contact/components/ContactSettingsForm";
import { getContactInbox } from "../contact/queries";
import { FeaturedProductsForm } from "./FeaturedProductsForm";
import { ProductPrivacyForm } from "./ProductPrivacyForm";
import { ProfileSectionsForm } from "./ProfileSectionsForm";
import { ProfileVisibilityForm } from "./ProfileVisibilityForm";

/**
 * Profil ayarlarının görünürlük (T-109) ve gizlilik (T-110) bölümleri. Oturum burada da doğrulanır
 * (proxy'ye tek başına güvenilmez); veri bir kez, kullanıcının oturumuyla okunur.
 */
export async function ProfileVisibilitySection() {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const [result, inboxResult] = await Promise.all([
    getProfileSettings(user.id),
    getContactInbox(user.id),
  ]);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  const { visibility, privacy, featured } = result.data;
  const accepts_contact_requests = visibility.preview.profile.accepts_contact_requests;

  return (
    <div className={layout.stack_loose}>
      <section aria-labelledby="profile-visibility-title" className={layout.stack}>
        <h2 id="profile-visibility-title">Görünürlük</h2>
        <ProfileVisibilityForm data={visibility} action={setProfileVisibilityAction} />
        {visibility.is_public ? (
          <div>
            <Link
              href={participantProfilePath(user.id)}
              className={buttonClass({ variant: "secondary" })}
            >
              Profilimi gör
            </Link>
          </div>
        ) : null}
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

      <section aria-labelledby="profile-featured-title" className={layout.stack}>
        <h2 id="profile-featured-title">Öne çıkan ürünler</h2>
        <FeaturedProductsForm data={featured} action={setFeaturedProductsAction} />
      </section>

      <section aria-labelledby="profile-contact-settings-title" className={layout.stack}>
        <h2 id="profile-contact-settings-title">İletişim istekleri</h2>
        <ContactSettingsForm
          accepts_contact_requests={accepts_contact_requests}
          is_public={visibility.is_public}
          action={setContactRequestsEnabledAction}
        />
        {inboxResult.ok ? (
          <ContactInboxSection
            requests={inboxResult.data.requests}
            blocks={inboxResult.data.blocks}
            blockAction={blockContactSenderAction}
            unblockAction={unblockContactSenderAction}
          />
        ) : (
          <ErrorMessage message={inboxResult.error} />
        )}
      </section>
    </div>
  );
}
