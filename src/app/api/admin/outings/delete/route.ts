export const runtime = "nodejs";

import { z } from "zod";

import { hasAdminSession } from "@/lib/admin-session";
import { deleteOuting } from "@/lib/data";
import { jsonError } from "@/lib/http";

const bodySchema = z.object({
  outingId: z.string().min(1),
});

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return jsonError("Unauthorized", 401);
  }

  try {
    const payload = bodySchema.parse(await request.json());
    return Response.json(await deleteOuting(payload.outingId));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }

    return jsonError(error instanceof Error ? error.message : "출사 삭제에 실패했습니다.");
  }
}
