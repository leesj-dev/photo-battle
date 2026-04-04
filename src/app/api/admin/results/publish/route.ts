export const runtime = "nodejs";

import { hasAdminSession } from "@/lib/admin-session";
import { publishResults } from "@/lib/data";
import { jsonError } from "@/lib/http";

export async function POST() {
  if (!(await hasAdminSession())) {
    return jsonError("Unauthorized", 401);
  }

  try {
    return Response.json(await publishResults());
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "결과 공개에 실패했습니다.");
  }
}
