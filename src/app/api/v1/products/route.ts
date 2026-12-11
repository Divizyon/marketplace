import { list_products } from "@/features/program-api/endpoints";

/** Program İzleme ürün listesi (docs/program-izleme-veri-sozlesmesi.md). Yalnızca GET. */
export function GET(request: Request) {
  return list_products(request);
}
