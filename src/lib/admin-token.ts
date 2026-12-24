import { createHmac, timingSafeEqual } from "node:crypto";

export const DEV_APP_SECRET = "photo-battle-dev-secret";
export const ADMIN_SESSION_SECONDS = 60 * 60 * 8;

// 저장소에 공개된 기본값은 프로덕션에서 서명 키로 쓸 수 없다.
export function resolveAppSecret(value: string | undefined, nodeEnv: string | undefined) {
  const secret = value?.trim() || DEV_APP_SECRET;
  return nodeEnv === "production" && secret === DEV_APP_SECRET ? null : secret;
}

function sign(expiresAt: string, secret: string) {
  return createHmac("sha256", secret).update(`admin-session:${expiresAt}`).digest("base64url");
}

export function createAdminToken(secret: string, now = Date.now()) {
  const expiresAt = String(now + ADMIN_SESSION_SECONDS * 1000);
  return `${expiresAt}.${sign(expiresAt, secret)}`;
}

export function verifyAdminToken(token: string | undefined, secret: string | null, now = Date.now()) {
  const match = token?.match(/^(\d{1,15})\.([\w-]{43})$/);
  if (!match || !secret) return false;

  const [, expiresAt, signature] = match;
  return (
    timingSafeEqual(Buffer.from(signature), Buffer.from(sign(expiresAt, secret))) &&
    now < Number(expiresAt)
  );
}
