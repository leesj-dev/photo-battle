import "server-only";

import { cookies } from "next/headers";

import { ADMIN_COOKIE } from "@/lib/constants";

const ADMIN_SESSION_VALUE = "admin";

export async function createAdminSession() {
  const store = await cookies();

  store.set(ADMIN_COOKIE, ADMIN_SESSION_VALUE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function clearAdminSession() {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}

export async function hasAdminSession() {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  return token === ADMIN_SESSION_VALUE;
}
