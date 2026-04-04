export const runtime = "nodejs";

import { z } from "zod";

import { submitVote } from "@/lib/data";
import { jsonError, requestIp } from "@/lib/http";
import { assertValidIdentity } from "@/lib/identity-validation";
import { checkRateLimit } from "@/lib/rate-limit";

const bodySchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(1),
  selectedPhotoIds: z.array(z.string().min(1)).length(3),
  quizAnswersInput: z
    .array(
      z.object({
        questionId: z.string().min(1),
        guessedMm: z.number().positive(),
        guessedMultiplier: z.number().positive(),
      }),
    )
    .length(3),
});

export async function POST(request: Request) {
  try {
    if (!checkRateLimit(`vote:${requestIp(request)}`, 8, 60_000)) {
      return jsonError("잠시 후 다시 시도해 주세요.", 429);
    }

    const payload = bodySchema.parse(await request.json());
    assertValidIdentity(payload.studentId, payload.name);
    return Response.json(await submitVote(payload));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }

    return jsonError(error instanceof Error ? error.message : "투표 제출에 실패했습니다.");
  }
}
