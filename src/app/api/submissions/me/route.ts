export const runtime = "nodejs";

import { cookies } from "next/headers";

import { EDIT_TOKEN_COOKIE } from "@/lib/constants";
import { lookupSubmission } from "@/lib/data";
import { jsonError } from "@/lib/http";
import { assertValidIdentity } from "@/lib/identity-validation";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get("studentId");
    const name = searchParams.get("name");

    if (!studentId || !name) {
      return jsonError("학번과 이름이 필요합니다.");
    }

    assertValidIdentity(studentId, name);

    const store = await cookies();
    const editToken = store.get(EDIT_TOKEN_COOKIE)?.value;
    return Response.json(await lookupSubmission(studentId, name, editToken));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "제출 조회에 실패했습니다.");
  }
}
