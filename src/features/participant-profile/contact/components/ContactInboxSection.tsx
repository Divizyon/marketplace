"use client";

import { useActionState } from "react";
import badge from "@/shared/ui/badge.module.css";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import type {
  ContactBlockAction,
  ContactBlockRow,
  ContactBlockState,
  ContactRequestRow,
} from "../types";
import styles from "./ContactInboxSection.module.css";

const INITIAL_BLOCK_STATE: ContactBlockState = {};

const DATE_FORMATTER = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE_FORMATTER.format(date);
}

/**
 * Gelen iletişim istekleri ve engellenen gönderenler (T-115 · AC-7.2.3-04).
 * Yalnız profil sahibine gösterilir; Program Ekibi göremez.
 */
export function ContactInboxSection({
  requests,
  blocks,
  blockAction,
  unblockAction,
}: {
  requests: readonly ContactRequestRow[];
  blocks: readonly ContactBlockRow[];
  blockAction: ContactBlockAction;
  unblockAction: ContactBlockAction;
}) {
  const [blockState, blockSubmit, blockPending] = useActionState(blockAction, INITIAL_BLOCK_STATE);
  const [unblockState, unblockSubmit, unblockPending] = useActionState(
    unblockAction,
    INITIAL_BLOCK_STATE,
  );
  const blockedEmails = new Set(blocks.map((b) => b.blocked_email.toLowerCase()));
  const pending = blockPending || unblockPending;

  return (
    <div className={layout.stack}>
      {blockState.error ? <ErrorMessage message={blockState.error} /> : null}
      {unblockState.error ? <ErrorMessage message={unblockState.error} /> : null}

      <div className={layout.stack_tight}>
        <h3>Gelen istekler</h3>
        {requests.length === 0 ? (
          <p className={layout.muted}>Henüz gelen iletişim isteğin yok.</p>
        ) : (
          <ul className={styles.list}>
            {requests.map((req) => {
              const normalized = req.sender_email.toLowerCase();
              const isBlocked = blockedEmails.has(normalized);
              return (
                <li key={req.id} className={styles.card}>
                  <div className={styles.head}>
                    <div className={styles.sender}>
                      <strong>{req.sender_name}</strong>
                      <span className={styles.email}>{req.sender_email}</span>
                      {isBlocked ? <span className={badge.badge}>Engellendi</span> : null}
                    </div>
                    <time className={styles.date} dateTime={req.created_at}>
                      {formatDate(req.created_at)}
                    </time>
                  </div>
                  <p className={styles.message}>{req.message}</p>
                  <div>
                    <form action={isBlocked ? unblockSubmit : blockSubmit}>
                      <input type="hidden" name="email" value={normalized} />
                      <Button type="submit" variant="text" compact disabled={pending}>
                        {isBlocked ? "Engeli kaldır" : "Göndereni engelle"}
                      </Button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {blocks.length > 0 ? (
        <div className={layout.stack_tight}>
          <h3>Engellenen adresler</h3>
          <ul className={styles.list}>
            {blocks.map((block) => (
              <li key={block.blocked_email} className={styles.block_row}>
                <span>{block.blocked_email}</span>
                <form action={unblockSubmit}>
                  <input type="hidden" name="email" value={block.blocked_email} />
                  <Button type="submit" variant="text" compact disabled={pending}>
                    Engeli kaldır
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
