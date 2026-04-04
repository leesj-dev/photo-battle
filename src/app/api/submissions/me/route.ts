export const runtime = "nodejs";

import { cookies } from "next/headers";

import { EDIT_TOKEN_COOKIE } from "@/lib/constants";
import { lookupSubmission } from "@/lib/data";
import { jsonError } from "@/lib/http";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("studentId");
  const name = searchParams.get("name");

  if (!studentId || !name) {
    return jsonError("학번과 이름이 필요합니다.");
  }

  const store = await cookies();
  const editToken = store.get(EDIT_TOKEN_COOKIE)?.value;
  return Response.json(await lookupSubmission(studentId, name, editToken));
}
