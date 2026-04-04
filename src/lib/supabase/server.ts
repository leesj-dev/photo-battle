import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getOptionalServerEnv } from "@/lib/env.server";

export function getServerSupabase() {
  const env = getOptionalServerEnv();

  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new Error("Supabase server credentials are missing.");
  }

  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
