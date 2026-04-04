import { createHash, randomBytes, randomUUID } from "node:crypto";

import { assertValidIdentity } from "@/lib/identity-validation";

export function normalizeIdentity(studentId: string, name: string) {
  const { studentId: normalizedStudentId, name: normalizedName } =
    assertValidIdentity(studentId, name);

  return {
    studentId: normalizedStudentId,
    name: normalizedName,
    key: `${normalizedStudentId.toLowerCase()}::${normalizedName.toLowerCase()}`,
  };
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createOpaqueToken() {
  return `${randomUUID().replaceAll("-", "")}${randomBytes(8).toString("hex")}`;
}
