export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export function requestIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}
