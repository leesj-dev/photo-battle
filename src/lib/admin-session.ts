import "server-only";

import { cookies } from "next/headers";

import { ADMIN_SESSION_SECONDS, createAdminToken, verifyAdminToken } from "@/lib/admin-token";
import { ADMIN_COOKIE } from "@/lib/constants";
import { getOptionalServerEnv } from "@/lib/env.server";

/** 서명 키가 없으면 세션을 만들지 않고 false를 돌려준다. */
export async function createAdminSession() {
  const { appSecret } = getOptionalServerEnv();
  if (!appSecret) return false;

  const store = await cookies();

  store.set(ADMIN_COOKIE, createAdminToken(appSecret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_SESSION_SECONDS,
  });
  return true;
}

export async function clearAdminSession() {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}

export async function hasAdminSession() {
  const store = await cookies();
  return verifyAdminToken(store.get(ADMIN_COOKIE)?.value, getOptionalServerEnv().appSecret);
}
