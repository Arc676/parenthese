import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal()),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, vi.fn()],
}))

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const { useAuth } = await import('./useAuth.js')

describe('erreurs de connexion', () => {
  it('clearAccountErrors vide l’erreur du formulaire et celle du fournisseur', () => {
    const auth = useAuth()
    auth.clearAccountErrors()
    expect(auth.setAccountError).toHaveBeenCalledWith('')
    expect(auth.setProviderError).toHaveBeenCalledWith('')
  })

  it('l’app ne vide plus l’erreur du formulaire seule', () => {
    const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8')
    expect(app).not.toMatch(/setAccountError\(''\)/)
    expect(app).toContain('auth.clearAccountErrors()')
  })
})
