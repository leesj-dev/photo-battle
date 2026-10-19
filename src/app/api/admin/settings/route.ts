export const runtime = "nodejs";

import { z } from "zod";

import { hasAdminSession } from "@/lib/admin-session";
import { updateEventSettings } from "@/lib/data";
import { jsonError } from "@/lib/http";

const bodySchema = z.object({
  activeOutingId: z.string().nullable(),
  outing: z.object({
    id: z.string().nullable().optional(),
    slug: z.string().nullable().optional(),
    mode: z.enum(["competition", "gallery"]).default("competition"),
    submissionEndAt: z.string().datetime().nullable().optional(),
    title: z.string().min(1),
    description: z.string(),
    submissionStartAt: z.string().datetime().nullable(),
    reviewStartAt: z.string().datetime().nullable(),
    votingStartAt: z.string().datetime().nullable(),
    resultsStartAt: z.string().datetime().nullable(),
  }),
});

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return jsonError("Unauthorized", 401);
  }

  try {
    const payload = bodySchema.parse(await request.json());
    const result = await updateEventSettings(payload);
    return Response.json({ ok: true, outingId: result.outingId });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(error.issues[0]?.message ?? "잘못된 요청입니다.");
    }
    return jsonError(error instanceof Error ? error.message : "설정 저장에 실패했습니다.");
  }
}
