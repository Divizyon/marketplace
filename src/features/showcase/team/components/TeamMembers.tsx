import Link from "next/link";
import { MemberAvatar } from "@/shared/participant-profile/MemberPreview";
import { isHttpsUrl } from "@/shared/product-detail/ProductDetail";
import { team_initials } from "@/shared/team/initials";
import layout from "@/shared/ui/layout.module.css";
import type { TeamMemberList } from "../types";
import styles from "./TeamMembers.module.css";

/**
 * Ekip üyeleri (AC-7.3.1-03). Profili açık üye adı, fotoğrafı ve profil bağlantısıyla görünür;
 * kapalı profiller yalnız sayıdır. Profil sayfası (T-111) gelene kadar bağlantı 404 verir.
 */
export function TeamMembers({ list: { members, hidden_count } }: { list: TeamMemberList }) {
  if (members.length === 0 && hidden_count === 0) return null;
  return (
    <section aria-labelledby="team-members-title" className={layout.stack}>
      <h2 id="team-members-title" className={styles.title}>
        Ekip
      </h2>
      {members.length > 0 ? (
        <ul className={styles.members}>
          {members.map((member, index) => (
            <li key={member.profile_id ?? index} className={styles.member}>
              <MemberAvatar
                src={member.avatar_url && isHttpsUrl(member.avatar_url) ? member.avatar_url : null}
                user_id={member.profile_id}
                initials={team_initials(member.name)}
                className={styles.avatar}
              />
              {member.profile_id ? (
                <Link href={`/profiles/${member.profile_id}`} className={styles.link}>
                  {member.name}
                </Link>
              ) : (
                <span>{member.name}</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {hidden_count > 0 ? (
        <p className={layout.muted}>
          {members.length > 0 ? `ve ${hidden_count} ekip üyesi` : `${hidden_count} ekip üyesi`}
        </p>
      ) : null}
    </section>
  );
}
