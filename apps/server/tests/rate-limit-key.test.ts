import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { rateLimitKey } from '../src/rate-limit-key';

function request({ uid, ip }: { uid?: string; ip?: string }): Request {
  return { authUser: uid ? { uid } : undefined, ip } as unknown as Request;
}

describe('rateLimitKey', () => {
  it('uses the authenticated uid before the IP', () => {
    expect(rateLimitKey(request({ uid: 'user-1', ip: '203.0.113.5' }))).toBe('user-1');
  });

  it('falls back to a stable key when there is no user or IP', () => {
    expect(rateLimitKey(request({}))).toBe('unknown');
  });

  it('groups IPv6 addresses by subnet so they cannot bypass the limit', () => {
    const first = rateLimitKey(request({ ip: '0123:4567:89ab:cd11:1111:1111:1111:1111' }));
    const sameSubnet = rateLimitKey(request({ ip: '0123:4567:89ab:cd22:2222:2222:2222:2222' }));
    const otherSubnet = rateLimitKey(request({ ip: '0123:4567:89ab:ee00:1111:1111:1111:1111' }));

    expect(first).toBe(sameSubnet);
    expect(first).not.toBe(otherSubnet);
  });
});
