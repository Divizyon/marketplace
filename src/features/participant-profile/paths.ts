/** Profil ayarları ekranının adresi (T-109). */
export const PROFILE_SETTINGS_PATH = "/profile/settings";

/**
 * Herkese açık katılımcı profilinin adresi tek yerde, `shared/participant-profile/paths.ts`'te
 * tanımlıdır (T-028, Tech Lead onayı 16 Ara); bu feature içindeki importlar bozulmasın diye buradan
 * da verilir.
 */
export { participantProfilePath } from "@/shared/participant-profile/paths";

/** Program Ekibi üyesinin kendi profil sayfası; yalnız kendisi görür. */
export const PROGRAM_PROFILE_PATH = "/profile/program";
