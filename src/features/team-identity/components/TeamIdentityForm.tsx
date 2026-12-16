"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button, buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import { Notice } from "@/shared/ui/Notice";
import { count_characters, STORY_MAX } from "../rules";
import type { IdentityFormState, TeamIdentity } from "../types";
import { send_team_image, type SendTeamImage } from "../upload-client";
import { TeamImageField } from "./TeamImageField";

type SaveAction = (state: IdentityFormState, form_data: FormData) => Promise<IdentityFormState>;

/**
 * Logo, kapak ve hikâye formu (T-119 · US-7.3.2). Üç alan tek "Kaydet" ile yazılır, incelemesiz
 * yansır. Sürüm çakışmasında kayıt yazılmaz ve yazılan metin ekranda kalır (AC-7.3.2-04).
 */
export function TeamIdentityForm({
  team,
  action,
  public_href,
  send = send_team_image,
}: {
  team: TeamIdentity;
  action: SaveAction;
  /** Halka açık sayfa; ekibin açık ürünü yoksa `null`. */
  public_href: string | null;
  /** Testte taklit edilir. */
  send?: SendTeamImage;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const [logo, set_logo] = useState(team.logo);
  const [cover, set_cover] = useState(team.cover);
  const [story, set_story] = useState(team.story);
  const [busy, set_busy] = useState({ logo: false, cover: false });
  const count = count_characters(story.trim());
  const story_error =
    count > STORY_MAX
      ? `Hikâye en fazla ${STORY_MAX} karakter olabilir.`
      : state.fieldErrors?.story;
  const image_pending = busy.logo || busy.cover;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form_data = new FormData();
    form_data.set("expected_updated_at", state.updated_at ?? team.updated_at);
    form_data.set("logo_path", logo?.path ?? "");
    form_data.set("cover_path", cover?.path ?? "");
    form_data.set("story", story);
    startTransition(() => submit(form_data));
  }

  return (
    <form className={form.form} onSubmit={save}>
      <TeamImageField
        team_id={team.id}
        kind="logo"
        value={logo}
        on_change={set_logo}
        on_busy_change={(logo_busy) => set_busy((current) => ({ ...current, logo: logo_busy }))}
        send={send}
      />
      <TeamImageField
        team_id={team.id}
        kind="cover"
        value={cover}
        on_change={set_cover}
        on_busy_change={(cover_busy) => set_busy((current) => ({ ...current, cover: cover_busy }))}
        send={send}
      />
      <div className={form.field}>
        <label htmlFor="team-story">Hikâye</label>
        <textarea
          id="team-story"
          rows={6}
          value={story}
          aria-invalid={story_error ? true : undefined}
          aria-describedby={story_error ? "team-story-error team-story-help" : "team-story-help"}
          onChange={(event) => set_story(event.target.value)}
        />
        {story_error ? (
          <p id="team-story-error" className={form.error}>
            <WarningIcon size={16} />
            <span>{story_error}</span>
          </p>
        ) : null}
        <p id="team-story-help" className={form.help}>
          {`Düz metin, en fazla ${STORY_MAX} karakter. ${count}/${STORY_MAX}`}
        </p>
      </div>

      <p className={form.help}>
        {image_pending
          ? "Kaydetmeden önce seçtiğiniz görseli kullanın ya da vazgeçin."
          : "Yüklediğiniz görseller ve metin, Kaydet'e bastığınızda ekip sayfasına yansır."}
      </p>
      {state.error ? <ErrorMessage message={state.error} /> : null}
      {state.success && !pending ? (
        <Notice tone="success" role="status" title="Ekip sayfası güncellendi." />
      ) : null}
      <div className={form.actions}>
        <Button type="submit" disabled={pending || image_pending || count > STORY_MAX}>
          {pending ? "Kaydediliyor…" : "Kaydet"}
        </Button>
        {public_href ? (
          <Link href={public_href} className={buttonClass({ variant: "text" })}>
            Ekip sayfasını gör
          </Link>
        ) : null}
      </div>
    </form>
  );
}
