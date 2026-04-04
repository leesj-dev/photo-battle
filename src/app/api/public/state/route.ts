export const runtime = "nodejs";

import { getPublicState } from "@/lib/data";

export async function GET() {
  return Response.json(await getPublicState());
}
