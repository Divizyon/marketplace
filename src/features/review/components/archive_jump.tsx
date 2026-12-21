import Link from "next/link";
import { connection } from "next/server";
import { buttonClass } from "@/shared/ui/Button";
import { count_archived_products } from "../queries";

/** Sayfanın üstünden arşiv bölümüne atlar; arşiv sayfanın en altında kaybolmasın (CU-z8r3fee69f). */
export async function ArchiveJump() {
  await connection();
  const count = await count_archived_products();
  return (
    <Link href="#archived" className={buttonClass({ variant: "secondary" })}>
      {count === null ? "Arşivlenmiş ürünlere git" : `Arşivlenmiş ürünlere git (${count})`}
    </Link>
  );
}
