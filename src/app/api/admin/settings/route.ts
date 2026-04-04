export const runtime = "nodejs";

import { z } from "zod";

import { hasAdminSession } from "@/lib/admin-session";
import { updateEventSettings } from "@/lib/data";
import { jsonError } from "@/lib/http";

const bodySchema = z.object({
  activeOutingId: z.string().nullable(),
  notices: z.array(z.string()).min(1),
  outing: z.object({
    id: z.string().nullable().optional(),
    slug: z.string().nullable().optional(),
    title: z.string().min(1),
    description: z.string(),
    submissionStartAt: z.string().nullable(),
    submissionEndAt: z.string().nullable(),
    reviewStartAt: z.string().nullable(),
    reviewEndAt: z.string().nullable(),
    votingStartAt: z.string().nullable(),
    votingEndAt: z.string().nullable(),
    resultsStartAt: z.string().nullable(),
    resultsEndAt: z.string().nullable(),
  }),
});

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return jsonError("Unauthorized", 401);
  }

  try {
    const payload = bodySchema.parse(await request.json());
    await updateEventSettings(payload);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }
    return jsonError(error instanceof Error ? error.message : "설정 저장에 실패했습니다.");
  }
}
