import { describe, expect, it } from 'vitest'

import { safeFileName, uniqueNames } from '../src/lib/tree-export'
import { zipSize, zipStream, type ZipEntry } from '../src/lib/zip-stream'

const entry = (name: string, text: string): ZipEntry => {
  const content = Buffer.from(text)
  return { name, size: content.length, read: async () => content }
}

describe('zip en flux', () => {
  it('annonce exactement la taille envoyée', async () => {
    const entries = [entry('Été.ged', '0 HEAD'), entry('medias/Zoé/Portrait.jpg', 'image'), entry('vide.txt', '')]
    const chunks: Buffer[] = []
    for await (const chunk of zipStream(entries)) chunks.push(chunk)
    expect(Buffer.concat(chunks).length).toBe(zipSize(entries))
  })

  it('passe en zip64 au-delà de 65 534 fichiers', async () => {
    const entries = Array.from({ length: 65_535 }, (_, n) => entry(`${n}.txt`, ''))
    let size = 0
    let tail = Buffer.alloc(0)
    for await (const chunk of zipStream(entries)) { size += chunk.length; tail = Buffer.concat([tail, chunk]).subarray(-98) }
    expect(size).toBe(zipSize(entries))
    expect(tail.readUInt32LE(0)).toBe(0x06064b50)
    expect(tail.readBigUInt64LE(32)).toBe(65_535n)
    expect(tail.readUInt32LE(56)).toBe(0x07064b50)
  })

  it('arrête le téléchargement si un fichier a changé de taille', async () => {
    const entries: ZipEntry[] = [{ name: 'a', size: 3, read: async () => Buffer.from('a') }]
    await expect(async () => { for await (const chunk of zipStream(entries)) void chunk }).rejects.toThrow('zip_entry_size_changed')
  })
})

describe('noms des fichiers exportés', () => {
  it('ne laisse passer ni chemin ni caractère refusé par Windows', () => {
    expect(safeFileName('../../etc/passwd', 'x')).toBe('etc passwd')
    expect(safeFileName('Noël : chez « Mamie » ?', 'x')).toBe('Noël chez « Mamie »')
    expect(safeFileName(' .. ', 'Photo')).toBe('Photo')
    expect(safeFileName('a'.repeat(300), 'x')).toHaveLength(60)
  })

  it('numérote les homonymes, sans tenir compte des majuscules', () => {
    const unique = uniqueNames()
    expect([unique('Photo', '.jpg'), unique('photo', '.jpg'), unique('Photo', '.jpg')]).toEqual(['Photo.jpg', 'photo (2).jpg', 'Photo (3).jpg'])
  })
})
