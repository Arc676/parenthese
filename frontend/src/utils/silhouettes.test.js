import { describe, expect, it } from 'vitest'
import { SILHOUETTE_URLS, silhouetteUrl } from './silhouettes.js'

describe('silhouetteUrl', () => {
  it('gives a woman one of the three women', () => {
    const women = [SILHOUETTE_URLS[0], SILHOUETTE_URLS[1], SILHOUETTE_URLS[3]]
    for (let id = 1; id <= 40; id++) expect(women).toContain(silhouetteUrl({ id, sex: 'female' }))
  })

  it('gives a man one of the two men', () => {
    const men = [SILHOUETTE_URLS[2], SILHOUETTE_URLS[4]]
    for (let id = 1; id <= 40; id++) expect(men).toContain(silhouetteUrl({ id, sex: 'male' }))
  })

  it('keeps the same silhouette for the same person', () => {
    expect(silhouetteUrl({ id: 'abc', sex: null })).toBe(silhouetteUrl({ id: 'abc', sex: null }))
  })

  it('uses every silhouette when the sex is unknown', () => {
    const seen = new Set(Array.from({ length: 60 }, (_, id) => silhouetteUrl({ id })))
    expect(seen.size).toBe(SILHOUETTE_URLS.length)
  })

  it('works without a person', () => {
    expect(SILHOUETTE_URLS).toContain(silhouetteUrl(null))
  })
})
