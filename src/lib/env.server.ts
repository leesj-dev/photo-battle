import "server-only";

export function getOptionalServerEnv() {
  return {
    databaseUrl: process.env.DATABASE_URL,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    uploadBucket: process.env.SUPABASE_UPLOAD_BUCKET ?? "photo-originals",
    publicBucket: process.env.SUPABASE_PUBLIC_BUCKET ?? "photo-public",
    adminPassword: process.env.ADMIN_PASSWORD,
    appSecret: process.env.APP_SECRET ?? "photo-battle-dev-secret",
  };
}

export function hasRuntimeBackend() {
  const env = getOptionalServerEnv();
  return Boolean(
    env.databaseUrl &&
      env.supabaseUrl &&
      env.supabaseAnonKey &&
      env.supabaseServiceRoleKey,
  );
}

export function missingBackendKeys() {
  const env = getOptionalServerEnv();
  const required = {
    DATABASE_URL: env.databaseUrl,
    NEXT_PUBLIC_SUPABASE_URL: env.supabaseUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: env.supabaseAnonKey,
    SUPABASE_SERVICE_ROLE_KEY: env.supabaseServiceRoleKey,
  };

  return Object.entries(required)
    .filter(([, value]) => !value)
    .map(([key]) => key);
}
