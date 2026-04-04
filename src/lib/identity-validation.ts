const STUDENT_ID_PATTERN = /^\d{8}$/;

export function normalizeStudentIdInput(value: string) {
  return value.replace(/\D+/g, "").slice(0, 8);
}

export function normalizeIdentityFields(studentId: string, name: string) {
  return {
    studentId: studentId.trim().replace(/\s+/g, ""),
    name: name.trim().normalize("NFKC").replace(/\s+/g, " "),
  };
}

export function getStudentIdError(studentId: string) {
  if (!studentId.trim()) {
    return "학번을 입력해 주세요.";
  }

  if (!STUDENT_ID_PATTERN.test(studentId.trim().replace(/\s+/g, ""))) {
    return "학번은 숫자 8자리로 입력해 주세요.";
  }

  return null;
}

export function getNameError(name: string) {
  const normalizedName = name.trim().normalize("NFKC").replace(/\s+/g, " ");

  if (!normalizedName) {
    return "이름을 입력해 주세요.";
  }

  return null;
}

export function getIdentityError(studentId: string, name: string) {
  return getStudentIdError(studentId) ?? getNameError(name);
}

export function assertValidIdentity(studentId: string, name: string) {
  const normalized = normalizeIdentityFields(studentId, name);
  const error = getIdentityError(normalized.studentId, normalized.name);

  if (error) {
    throw new Error(error);
  }

  return normalized;
}
