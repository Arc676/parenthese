import { describe, expect, it } from 'vitest'

import { rateLimitKey } from '../src/lib/rate-limit-key.js'

describe('limites d’essais par bloc IPv6', () => {
  it('compte toutes les adresses d’un même /64 ensemble', () => {
    expect(rateLimitKey('2a01:e0a:12:3456:1111:2222:3333:4444')).toBe('2a01:e0a:12:3456::/64')
    expect(rateLimitKey('2a01:e0a:12:3456::9')).toBe('2a01:e0a:12:3456::/64')
    expect(rateLimitKey('2A01:0E0A:0012:3456:abcd::1')).toBe('2a01:e0a:12:3456::/64')
    expect(rateLimitKey('2a01:e0a::1')).toBe('2a01:e0a:0:0::/64')
    expect(rateLimitKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64')
  })

  it('laisse les adresses IPv4 telles quelles', () => {
    expect(rateLimitKey('203.0.113.7')).toBe('203.0.113.7')
    expect(rateLimitKey('::ffff:203.0.113.7')).toBe('::ffff:203.0.113.7')
  })
})
