/**
 * Allows `limit` calls per key in each period. It counts in memory, which is enough for the
 * one web process this project runs (no Redis, D9). A restart clears it.
 */
export function createRateLimit(limit: number, periodMs: number, now: () => number = Date.now) {
  const counters = new Map<string, { calls: number; endsAt: number }>();

  return function isAllowed(key: string): boolean {
    const time = now();
    const counter = counters.get(key);
    if (counter && counter.endsAt > time) {
      counter.calls += 1;
      return counter.calls <= limit;
    }
    // A new period starts. Finished ones are removed here, so the map does not grow forever.
    for (const [oldKey, old] of counters) {
      if (old.endsAt <= time) counters.delete(oldKey);
    }
    counters.set(key, { calls: 1, endsAt: time + periodMs });
    return true;
  };
}

/** The visitor's address. Cloudflare Tunnel sets the first header, Next.js the second. */
export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}
