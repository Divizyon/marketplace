import Link from "next/link";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import styles from "./profile_settings.module.css";
import {
  setFeaturedProductsAction,
  setProfileAboutAction,
  setProfileSectionAction,
} from "../actions";
import { participantProfilePath, PROFILE_SETTINGS_PATH, PROGRAM_PROFILE_PATH } from "../paths";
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
import { ProfileAboutForm } from "./ProfileAboutForm";
import { ProfileSectionsForm } from "./ProfileSectionsForm";

/**
 * Profil ayarlarının bölümleri: tanıtım (T-194), bölüm gizliliği (T-110), öne çıkanlar (T-111) ve iletişim (T-115).
 * Profil tümden gizlenemez (T-150, PO kararı 19 Ara 2026). Oturum burada da doğrulanır
 * (proxy'ye tek başına güvenilmez); veri bir kez, kullanıcının oturumuyla okunur.
 */
export async function ProfileVisibilitySection() {
  const user = await requireUser(PROFILE_SETTINGS_PATH);
  const [result, inboxResult, program_team] = await Promise.all([
    getProfileSettings(user.id),
    getContactInbox(user.id),
    canViewProgramPanel(),
  ]);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  const { has_public_profile, about, accepts_contact_requests, privacy, featured } = result.data;

  return (
    <div className={styles.page}>
      <section aria-labelledby="profile-about-settings-title" className={styles.card}>
        <div className={styles.head}>
          <h2 id="profile-about-settings-title">Tanıtım</h2>
          <p>Profilinde herkese görünür. Boş bıraktığın alan profilinde çıkmaz.</p>
        </div>
        <ProfileAboutForm about={about} action={setProfileAboutAction} />
      </section>

      <section aria-labelledby="profile-sections-title" className={styles.card}>
        <div className={styles.head}>
          <h2 id="profile-sections-title">Profil bölümleri</h2>
          <p>
            Profilinde hangi bölümlerin görüneceğini seç. Gizlediğin bölüm profilinde hiç görünmez.
          </p>
        </div>
        <ProfileSectionsForm sections={privacy.sections} action={setProfileSectionAction} />
        {program_team || has_public_profile ? (
          <div>
            <Link
              href={program_team ? PROGRAM_PROFILE_PATH : participantProfilePath(user.id)}
              className={buttonClass({ variant: "secondary" })}
            >
              Profilimi gör
            </Link>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="profile-featured-title" className={styles.card}>
        <div className={styles.head}>
          <h2 id="profile-featured-title">Öne çıkan ürünler</h2>
        </div>
        <FeaturedProductsForm data={featured} action={setFeaturedProductsAction} />
      </section>

      <section aria-labelledby="profile-contact-settings-title" className={styles.card}>
        <div className={styles.head}>
          <h2 id="profile-contact-settings-title">İletişim istekleri</h2>
        </div>
        <ContactSettingsForm
          accepts_contact_requests={accepts_contact_requests}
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
