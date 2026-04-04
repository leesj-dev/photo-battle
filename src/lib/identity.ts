import { createHash, randomBytes, randomUUID } from "node:crypto";

export function normalizeIdentity(studentId: string, name: string) {
  const normalizedStudentId = studentId.trim().replace(/\s+/g, "");
  const normalizedName = name.trim().normalize("NFKC").replace(/\s+/g, " ");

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
