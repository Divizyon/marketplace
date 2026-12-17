import { append_crop } from "@/shared/images/crop-form";
import type { CropArea } from "@/shared/images/types";
import { send_image_form } from "@/shared/images/upload";
import type { TeamImageKind, TeamImageResponse } from "./types";

export type SendTeamImage = (request: {
  team_id: string;
  kind: TeamImageKind;
  file: File;
  crop: CropArea;
  on_progress: (fraction: number) => void;
}) => { promise: Promise<TeamImageResponse>; abort: () => void };

/** Ekip görselini gönderir (docs/kararlar.md · B-14): istek başına tek dosya, kırpma sunucuda. */
export const send_team_image: SendTeamImage = ({ team_id, kind, file, crop, on_progress }) => {
  const form_data = new FormData();
  form_data.append("kind", kind);
  form_data.append("file", file);
  append_crop(form_data, crop);
  return send_image_form<Extract<TeamImageResponse, { ok: true }>>({
    url: `/products/teams/${encodeURIComponent(team_id)}/images`,
    form_data,
    on_progress,
  });
};
