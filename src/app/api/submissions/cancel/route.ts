export const runtime = "nodejs";

import { cookies } from "next/headers";
import { z } from "zod";

import { EDIT_TOKEN_COOKIE } from "@/lib/constants";
import { cancelSubmission } from "@/lib/data";
import { jsonError } from "@/lib/http";
import { assertValidIdentity } from "@/lib/identity-validation";

const bodySchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const payload = bodySchema.parse(await request.json());
    assertValidIdentity(payload.studentId, payload.name);
    const store = await cookies();
    const editToken = store.get(EDIT_TOKEN_COOKIE)?.value;

    if (!editToken) {
      return jsonError("이 브라우저에서 관리 가능한 제출을 찾지 못했습니다.", 404);
    }

    await cancelSubmission({
      ...payload,
      editToken,
    });
    store.delete(EDIT_TOKEN_COOKIE);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }

    return jsonError(error instanceof Error ? error.message : "제출 취소에 실패했습니다.");
  }
}
