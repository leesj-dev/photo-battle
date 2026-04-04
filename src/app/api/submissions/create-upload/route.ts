export const runtime = "nodejs";

import { z } from "zod";

import { createSignedUploads } from "@/lib/data";
import { jsonError, requestIp } from "@/lib/http";
import { assertValidIdentity } from "@/lib/identity-validation";
import { checkRateLimit } from "@/lib/rate-limit";

const bodySchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(1),
  files: z
    .array(
      z.object({
        name: z.string().min(1),
        type: z.string().min(1),
      }),
    )
    .min(1)
    .max(5),
});

export async function POST(request: Request) {
  try {
    if (!checkRateLimit(`create-upload:${requestIp(request)}`, 12, 60_000)) {
      return jsonError("잠시 후 다시 시도해 주세요.", 429);
    }

    const payload = bodySchema.parse(await request.json());
    assertValidIdentity(payload.studentId, payload.name);
    return Response.json(await createSignedUploads(payload));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }
    return jsonError(error instanceof Error ? error.message : "업로드 URL 생성에 실패했습니다.");
  }
}
