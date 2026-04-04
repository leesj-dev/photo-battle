import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";

import { ADMIN_COOKIE } from "@/lib/constants";
import { getOptionalServerEnv } from "@/lib/env.server";

function sign(value: string) {
  const secret = getOptionalServerEnv().appSecret;
  return createHmac("sha256", secret).update(value).digest("base64url");
}

function encode(payload: Record<string, string>) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(token: string) {
  const [body, signature] = token.split(".");
  if (!body || !signature) {
    return null;
  }

  const expected = sign(body);
  const actual = Buffer.from(signature);
  const wanted = Buffer.from(expected);

  if (
    actual.byteLength !== wanted.byteLength ||
    !timingSafeEqual(actual, wanted)
  ) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      scope: string;
      issuedAt: string;
    };
  } catch {
    return null;
  }
}

export async function createAdminSession() {
  const store = await cookies();
  const token = encode({
    scope: "admin",
    issuedAt: new Date().toISOString(),
  });

  store.set(ADMIN_COOKIE, token, {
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

  if (!token) {
    return false;
  }

  const payload = decode(token);
  return payload?.scope === "admin";
}
