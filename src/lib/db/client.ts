import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/lib/db/schema";
import { getOptionalServerEnv } from "@/lib/env.server";

const globalForDb = globalThis as typeof globalThis & {
  __photoBattlePgClient?: postgres.Sql;
};

let client: postgres.Sql | null = null;

function createClient(databaseUrl: string) {
  return postgres(databaseUrl, {
    prepare: false,
    max: process.env.NODE_ENV === "development" ? 5 : 10,
    connect_timeout: 10,
    idle_timeout: 20,
    max_lifetime: 60 * 30,
  });
}

export function getDb() {
  const { databaseUrl } = getOptionalServerEnv();

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!client) {
    client =
      globalForDb.__photoBattlePgClient ?? createClient(databaseUrl);

    if (process.env.NODE_ENV === "development") {
      globalForDb.__photoBattlePgClient = client;
    }
  }

  return drizzle(client, { schema });
}
