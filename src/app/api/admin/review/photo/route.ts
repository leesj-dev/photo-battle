export const runtime = "nodejs";

import { z } from "zod";

import { hasAdminSession } from "@/lib/admin-session";
import { updatePhotoReview } from "@/lib/data";
import { jsonError } from "@/lib/http";

const bodySchema = z.object({
  photoId: z.string().min(1),
  reviewStatus: z.enum(["pending", "approved", "rejected"]),
  cropFree: z.boolean(),
  quizCandidate: z.boolean(),
});

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return jsonError("Unauthorized", 401);
  }

  try {
    const payload = bodySchema.parse(await request.json());
    await updatePhotoReview(payload);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }
    return jsonError(error instanceof Error ? error.message : "검수 저장에 실패했습니다.");
  }
}
