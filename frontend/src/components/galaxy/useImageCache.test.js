import { describe, expect, it } from 'vitest'
import { createImageCache } from './useImageCache'

function setup(options = {}) {
  let time = 0
  const images = []
  const frames = []
  let loads = 0
  const cache = createImageCache({
    max: 3,
    maxLoading: 2,
    onLoad: () => { loads += 1 },
    now: () => time,
    schedule: (callback) => frames.push(callback),
    createImage: () => {
      const img = { src: '', decode: () => Promise.resolve() }
      images.push(img)
      return img
    },
    ...options,
  })
  const finish = async (img) => {
    img.onload()
    await Promise.resolve()
    await Promise.resolve()
  }
  const flushFrames = () => frames.splice(0).forEach((callback) => callback())
  return { cache, images, finish, flushFrames, tick: (ms) => { time += ms }, loads: () => loads }
}

describe('createImageCache', () => {
  it('ne charge que ce qui est demandé, quelques images à la fois', () => {
    const { cache, images } = setup()
    cache.request('/a')
    cache.request('/b')
    cache.request('/c')
    expect(images.map((img) => img.src)).toEqual(['/a', '/b'])
    expect(cache.loadingCount).toBe(2)
  })

  it("lance la suivante quand une image arrive, la dernière demandée d'abord", async () => {
    const { cache, images, finish } = setup()
    for (const url of ['/a', '/b', '/c', '/d']) cache.request(url)
    await finish(images[0])
    expect(images.map((img) => img.src)).toEqual(['/a', '/b', '/d'])
    expect(cache.get('/a')).toBe(images[0])
  })

  it('un seul redessin pour plusieurs images arrivées dans la même image', async () => {
    const { cache, images, finish, flushFrames, loads } = setup()
    cache.request('/a')
    cache.request('/b')
    await finish(images[0])
    await finish(images[1])
    flushFrames()
    expect(loads()).toBe(1)
  })

  it('oublie une demande restée sans suite : la personne est sortie de l’écran', async () => {
    const { cache, images, finish, tick } = setup()
    for (const url of ['/a', '/b', '/c']) cache.request(url)
    tick(5000)
    await finish(images[0])
    expect(images).toHaveLength(2)
  })

  it('garde la limite : la plus ancienne image part, une image relue reste', async () => {
    const { cache, images, finish, tick } = setup({ maxLoading: 1 })
    for (const url of ['/a', '/b', '/c']) {
      cache.request(url)
      await finish(images.at(-1))
    }
    tick(2000)
    cache.get('/a')
    cache.request('/d')
    await finish(images.at(-1))
    expect(cache.size).toBe(3)
    expect(cache.get('/b')).toBeUndefined()
    expect(cache.get('/a')).toBe(images[0])
  })

  it("ne chasse pas une image dessinée à l'instant : la suivante attend", async () => {
    const { cache, images, finish } = setup({ maxLoading: 1 })
    for (const url of ['/a', '/b', '/c']) {
      cache.request(url)
      await finish(images.at(-1))
    }
    cache.request('/d')
    expect(images).toHaveLength(3)
    expect(cache.size).toBe(3)
  })

  it("ne redemande pas une image en erreur avant qu'on oublie les échecs", () => {
    const { cache, images } = setup()
    cache.request('/a')
    images[0].onerror()
    cache.request('/a')
    expect(images).toHaveLength(1)
    cache.forgetFailures()
    cache.request('/a')
    expect(images).toHaveLength(2)
  })
})
