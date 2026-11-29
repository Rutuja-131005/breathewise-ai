import type { NextFunction, Request, Response } from 'express';

interface RateBucket {
  timestamps: number[];
}

const MAX_BUCKETS = 5000;

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    // Rely on Express req.ip (governed by app.set('trust proxy', ...)) rather than
    // reading spoofable X-Forwarded-For headers directly.
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - options.windowMs;

    let bucket = buckets.get(clientIp);
    if (!bucket) {
      if (buckets.size >= MAX_BUCKETS) {
        for (const [ip, b] of buckets.entries()) {
          if (b.timestamps.every((ts) => ts <= cutoff)) {
            buckets.delete(ip);
          }
        }
        if (buckets.size >= MAX_BUCKETS) {
          const oldestIp = buckets.keys().next().value;
          if (oldestIp !== undefined) {
            buckets.delete(oldestIp);
          }
        }
      }
      bucket = { timestamps: [] };
      buckets.set(clientIp, bucket);
    }

    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= options.maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((bucket.timestamps[0] + options.windowMs - now) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: options.message,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    bucket.timestamps.push(now);
    next();
  };
}
