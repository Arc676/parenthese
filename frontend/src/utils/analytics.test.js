import { describe, expect, it } from 'vitest'
import { scrubAnalyticsEvent, scrubSecretPaths, toInteractionMediaType, toJourneyRole, toOpaqueTreeId } from './analytics'

describe('analytics helpers', () => {
  it('maps journey roles for shared visitors', () => {
    expect(toJourneyRole({ accessMode: 'share', role: 'visitor' })).toBe('visitor')
    expect(toJourneyRole({ accessMode: 'share', role: 'contributor' })).toBe('family')
    expect(toJourneyRole({ accessMode: 'member', role: 'owner' })).toBe('owner')
  })

  it('normalizes media types for tree interaction', () => {
    expect(toInteractionMediaType('photo')).toBe('photo')
    expect(toInteractionMediaType('video')).toBe('video')
    expect(toInteractionMediaType('audio')).toBe('text')
    expect(toInteractionMediaType('')).toBe('text')
  })

  it('hashes tree ids into opaque stable ids', () => {
    expect(toOpaqueTreeId('tree-123')).toMatch(/^[a-f0-9]+$/)
    expect(toOpaqueTreeId('tree-123')).toBe(toOpaqueTreeId('tree-123'))
    expect(toOpaqueTreeId('tree-123')).not.toBe(toOpaqueTreeId('tree-456'))
  })

  it('never lets a tree slug leave the browser', () => {
    expect(scrubSecretPaths('https://app.parenthese.io/arbre/dupont-x7Kq?ref=1#p')).toBe('https://app.parenthese.io/arbre/:slug?ref=1#p')
    expect(scrubSecretPaths('/arbre/dupont-x7Kq')).toBe('/arbre/:slug')
    expect(scrubSecretPaths('https://x.io/?return_url=https%3A%2F%2Fapp.parenthese.io%2Farbre%2Fdupont%2Dx7Kq&a=1'))
      .toBe('https://x.io/?return_url=https%3A%2F%2Fapp.parenthese.io%2Farbre%2F%3Aslug&a=1')
    expect(scrubSecretPaths('/aide/')).toBe('/aide/')
    expect(scrubSecretPaths('https://app.parenthese.io/invitation/Ab3_xYz-0123456789abcd?x=1')).toBe('https://app.parenthese.io/invitation/:token?x=1')
    expect(scrubSecretPaths('https://x.io/?u=https%3A%2F%2Fapp.parenthese.io%2Finvitation%2FAb3_xYz-0123456789abcd')).toBe('https://x.io/?u=https%3A%2F%2Fapp.parenthese.io%2Finvitation%2F%3Atoken')

    const event = scrubAnalyticsEvent({
      event: 'tree_viewed',
      properties: { $current_url: 'https://app.parenthese.io/arbre/abc', $pathname: '/arbre/abc', $referrer: 'https://app.parenthese.io/arbre/abc/', n: 3 },
      $set_once: { $initial_current_url: 'https://app.parenthese.io/arbre/abc', $initial_pathname: '/arbre/abc' },
    })
    expect(JSON.stringify(event)).not.toContain('abc')
    expect(event.properties.$pathname).toBe('/arbre/:slug')
    expect(event.properties.n).toBe(3)
    expect(scrubAnalyticsEvent(null)).toBeNull()
  })
})
