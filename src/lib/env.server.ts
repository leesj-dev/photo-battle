import "server-only";

import { resolveAppSecret } from "@/lib/admin-token";

export function getOptionalServerEnv() {
  return {
    databaseUrl: process.env.DATABASE_URL,
    r2AccountId: process.env.R2_ACCOUNT_ID,
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID,
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    r2Endpoint: process.env.R2_ENDPOINT,
    uploadBucket: process.env.R2_UPLOAD_BUCKET ?? "photo-originals",
    publicBucket: process.env.R2_PUBLIC_BUCKET ?? "photo-public",
    adminPassword: process.env.ADMIN_PASSWORD,
    appSecret: resolveAppSecret(process.env.APP_SECRET, process.env.NODE_ENV),
  };
}

export function hasRuntimeBackend() {
  const env = getOptionalServerEnv();
  return Boolean(
    env.databaseUrl &&
      env.r2AccountId &&
      env.r2AccessKeyId &&
      env.r2SecretAccessKey,
  );
}

export function missingBackendKeys() {
  const env = getOptionalServerEnv();
  const required = {
    DATABASE_URL: env.databaseUrl,
    R2_ACCOUNT_ID: env.r2AccountId,
    R2_ACCESS_KEY_ID: env.r2AccessKeyId,
    R2_SECRET_ACCESS_KEY: env.r2SecretAccessKey,
  };

  return Object.entries(required)
    .filter(([, value]) => !value)
    .map(([key]) => key);
}
