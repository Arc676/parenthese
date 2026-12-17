import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { currentNotification, dismissNotification, notifySent } from './notify.js'
import en from '../i18n/en/index.js'

describe('confirmation d’envoi du proche', () => {
  it('un seul texte, quel que soit ce qui est envoyé', () => {
    notifySent()
    expect(currentNotification().message).toBe('Merci, c’est envoyé')
    dismissNotification()
    expect(en['Merci, c’est envoyé']).toBe("Thanks, it's sent")
  })

  it('les fiches, souvenirs, photos et moments passent tous par notifySent', () => {
    const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
    for (const path of ['../App.jsx', '../components/PersonCard.jsx', '../hooks/useMediaManager.js']) {
      expect(read(path)).not.toMatch(/c['’]est envoyé|le verra et l'ajoutera/)
    }
  })
})
