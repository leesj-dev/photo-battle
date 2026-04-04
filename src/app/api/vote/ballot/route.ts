export const runtime = "nodejs";

import { z } from "zod";

import { getVoteBallot } from "@/lib/data";
import { jsonError, requestIp } from "@/lib/http";
import { assertValidIdentity } from "@/lib/identity-validation";
import { checkRateLimit } from "@/lib/rate-limit";

const bodySchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    if (!checkRateLimit(`vote-ballot:${requestIp(request)}`, 20, 60_000)) {
      return jsonError("잠시 후 다시 시도해 주세요.", 429);
    }

    const payload = bodySchema.parse(await request.json());
    assertValidIdentity(payload.studentId, payload.name);
    return Response.json(await getVoteBallot(payload));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }

    return jsonError(
      error instanceof Error ? error.message : "투표 후보를 불러오지 못했습니다.",
    );
  }
}
