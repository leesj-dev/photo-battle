export const runtime = "nodejs";

import { cookies } from "next/headers";
import { z } from "zod";

import { EDIT_TOKEN_COOKIE } from "@/lib/constants";
import { finalizeSubmission } from "@/lib/data";
import { jsonError } from "@/lib/http";
import { assertValidIdentity } from "@/lib/identity-validation";

const bodySchema = z.object({
  studentId: z.string().min(1),
  name: z.string().min(1),
  uploadedFiles: z
    .array(
      z.object({
        path: z.string().min(1),
        name: z.string().min(1),
        type: z.string().min(1),
      }),
    )
    .min(1)
    .max(5),
});

export async function POST(request: Request) {
  try {
    const payload = bodySchema.parse(await request.json());
    assertValidIdentity(payload.studentId, payload.name);
    const submission = await finalizeSubmission(payload);
    const store = await cookies();

    store.set(EDIT_TOKEN_COOKIE, submission.editToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return Response.json(submission);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }

    return jsonError(error instanceof Error ? error.message : "제출 확정에 실패했습니다.");
  }
}
