"use client";

import { createClient } from "@supabase/supabase-js";

import { getClientEnv } from "@/lib/env";

let browserClient: ReturnType<typeof createClient> | null = null;

export function getBrowserSupabase() {
  const env = getClientEnv();

  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    throw new Error("Supabase public env is not configured.");
  }

  if (!browserClient) {
    browserClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return browserClient;
}
