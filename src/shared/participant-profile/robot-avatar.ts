/**
 * Fotoğrafı olmayan kişinin robot avatarı (T-197). Renk ve biçim `user_id`'den seçilir: aynı kişi
 * her yerde ve her açılışta aynı robotu görür, veritabanında bir şey saklanmaz.
 * Sayılar ya da dizilerin sırası değişirse kişilerin robotu da değişir.
 */
export const ROBOT_COLORS = [
  "#c77f28",
  "#5a48b0",
  "#23786a",
  "#b5463a",
  "#2f66b3",
  "#8e3f7c",
  "#4d7a3a",
  "#46586e",
  "#a0552d",
  "#1f7f99",
  "#7350a8",
  "#a83e5c",
] as const;

/** Kafa (4), tepe (3), göz (4) ve ağzın (3) birlikte dolaşan sırası. */
export const ROBOT_FORM_COUNT = 12;

export type RobotVariant = { color: string; form: number };

export function robot_variant(user_id: string): RobotVariant {
  let hash = 0;
  for (const char of user_id.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const colors = ROBOT_COLORS.length;
  return {
    color: ROBOT_COLORS[hash % colors] ?? ROBOT_COLORS[0],
    form: Math.floor(hash / colors) % ROBOT_FORM_COUNT,
  };
}
