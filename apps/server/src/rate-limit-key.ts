import type { Request } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';

/**
 * Key used by the per-user rate limiters.
 *
 * Signed-in requests are limited by uid. Anonymous requests fall back to the
 * client IP, normalised by express-rate-limit's IPv6 helper so that a whole
 * subnet shares one limit instead of each address bypassing it.
 */
export function rateLimitKey(req: Request): string {
  if (req.authUser?.uid) return req.authUser.uid;
  return req.ip ? ipKeyGenerator(req.ip) : 'unknown';
}
