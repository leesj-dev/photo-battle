export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { getPublicState } from "@/lib/data";

export async function GET() {
  return Response.json(await getPublicState());
}
