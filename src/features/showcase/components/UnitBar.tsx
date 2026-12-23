import { readUnit } from "@/shared/units/server";
import { UnitChips } from "./UnitChips";

/** Mobil birim satırı, çerezdeki birimle çizilir. Çerez okuduğu için <Suspense> içinde kullanılır. */
export async function UnitBar() {
  return <UnitChips unit={await readUnit(null)} />;
}
