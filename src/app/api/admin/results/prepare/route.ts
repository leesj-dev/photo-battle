export const runtime = "nodejs";

import { hasAdminSession } from "@/lib/admin-session";
import { prepareResults } from "@/lib/data";
import { jsonError } from "@/lib/http";

export async function POST() {
  if (!(await hasAdminSession())) {
    return jsonError("Unauthorized", 401);
  }

  try {
    return Response.json(await prepareResults());
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "결과 집계에 실패했습니다.");
  }
}
