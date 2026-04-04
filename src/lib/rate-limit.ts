const windows = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
) {
  const now = Date.now();
  const history = windows.get(key) ?? [];
  const trimmed = history.filter((timestamp) => now - timestamp < windowMs);

  if (trimmed.length >= maxRequests) {
    windows.set(key, trimmed);
    return false;
  }

  trimmed.push(now);
  windows.set(key, trimmed);
  return true;
}
