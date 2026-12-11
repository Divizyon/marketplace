import { list_maturity_levels } from "@/features/program-api/endpoints";

/** Program İzleme olgunluk ölçeği (docs/program-izleme-veri-sozlesmesi.md). Yalnızca GET. */
export function GET(request: Request) {
  return list_maturity_levels(request);
}
