import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/lib/db/schema";
import { getOptionalServerEnv } from "@/lib/env.server";

let client: postgres.Sql | null = null;

export function getDb() {
  const { databaseUrl } = getOptionalServerEnv();

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!client) {
    client = postgres(databaseUrl, {
      prepare: false,
      max: 1,
    });
  }

  return drizzle(client, { schema });
}
