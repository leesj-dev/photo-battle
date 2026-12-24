export const runtime = "nodejs";

import { z } from "zod";

import { createAdminSession } from "@/lib/admin-session";
import { getOptionalServerEnv } from "@/lib/env.server";
import { jsonError } from "@/lib/http";

const bodySchema = z.object({
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const payload = bodySchema.parse(await request.json());
    const expected = getOptionalServerEnv().adminPassword;

    if (!expected) {
      return jsonError("ADMIN_PASSWORD가 설정되지 않았습니다.", 500);
    }

    if (payload.password !== expected) {
      return jsonError("비밀번호가 올바르지 않습니다.", 401);
    }

    if (!(await createAdminSession())) {
      return jsonError("APP_SECRET이 설정되지 않았습니다.", 500);
    }

    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }
    return jsonError("로그인에 실패했습니다.");
  }
}
