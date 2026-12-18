import Link from "next/link";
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
              <Avatar name={member.name} url={member.avatar_url} />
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

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (!url || !isHttpsUrl(url)) {
    return (
      <span aria-hidden="true" className={styles.avatar}>
        {team_initials(name)}
      </span>
    );
  }
  return (
    // Fotoğraf dış kaynaklıdır; ad yanında yazdığı için süs olarak işaretlenir.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" className={styles.avatar} />
  );
}
