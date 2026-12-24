import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import {
  ADMIN_SESSION_SECONDS,
  createAdminToken,
  DEV_APP_SECRET,
  resolveAppSecret,
  verifyAdminToken,
} from "../src/lib/admin-token";

const secret = "test-secret";
const now = Date.UTC(2026, 0, 1);
const token = createAdminToken(secret, now);
const [expiresAt, signature] = token.split(".");

test("서명한 관리자 세션은 만료 전까지만 유효하다", () => {
  const expiry = now + ADMIN_SESSION_SECONDS * 1000;
  assert.equal(verifyAdminToken(token, secret, now), true);
  assert.equal(verifyAdminToken(token, secret, expiry - 1), true);
  assert.equal(verifyAdminToken(token, secret, expiry), false);
});

test("위조한 관리자 세션을 거부한다", () => {
  const unscoped = createHmac("sha256", secret).update(expiresAt).digest("base64url");
  const forged = [
    undefined,
    "",
    "admin",
    expiresAt,
    `${expiresAt}.`,
    `${expiresAt}.${"A".repeat(43)}`,
    `${expiresAt}.${"가".repeat(43)}`,
    `${expiresAt}.${unscoped}`,
    createAdminToken("other-secret", now),
    createAdminToken(DEV_APP_SECRET, now),
  ];
  for (const value of forged) assert.equal(verifyAdminToken(value, secret, now), false, String(value));
});

test("변조한 관리자 세션을 거부한다", () => {
  const flipped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
  const tampered = [
    `${Number(expiresAt) + 1}.${signature}`,
    `0${expiresAt}.${signature}`,
    `${expiresAt}.${flipped}`,
    `${token}=`,
    `${token}\n`,
    ` ${token}`,
  ];
  for (const value of tampered) assert.equal(verifyAdminToken(value, secret, now), false, value);
});

test("프로덕션에서 APP_SECRET이 없거나 공개된 기본값이면 관리자 세션을 거부한다", () => {
  for (const value of [undefined, "", "  ", DEV_APP_SECRET]) {
    const resolved = resolveAppSecret(value, "production");
    assert.equal(resolved, null);
    assert.equal(verifyAdminToken(createAdminToken(DEV_APP_SECRET, now), resolved, now), false);
  }
  assert.equal(resolveAppSecret(secret, "production"), secret);
  assert.equal(resolveAppSecret(undefined, "development"), DEV_APP_SECRET);
  assert.equal(resolveAppSecret("", "development"), DEV_APP_SECRET);
});
