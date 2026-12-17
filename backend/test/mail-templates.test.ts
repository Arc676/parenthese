import { describe, expect, it } from 'vitest'

import { MAIL_LOCALES, MAIL_TEMPLATES, mailLocale, renderMail } from '../src/lib/mail-templates.js'

describe('gabarits de mail', () => {
  it('chaque gabarit existe dans chaque langue, avec le lien dans le texte et le HTML', () => {
    for (const locale of MAIL_LOCALES) {
      for (const template of Object.keys(MAIL_TEMPLATES) as (keyof typeof MAIL_TEMPLATES)[]) {
        const mail = renderMail(template, locale, { name: 'Jeanne', link: 'https://arbre.example.test/#reset=abc', provider: 'Google' })
        expect(mail.subject).toBeTruthy()
        expect(mail.text).toContain('Jeanne')
        expect(mail.text).not.toMatch(/\{\w+\}/)
        if (template === 'password_reset') {
          expect(mail.text).toContain('https://arbre.example.test/#reset=abc')
          expect(mail.html).toContain('href="https://arbre.example.test/#reset=abc"')
        } else {
          expect(mail.text).toContain('Google')
          expect(mail.html).not.toContain('href=')
        }
      }
    }
  })

  it('le prénom est échappé dans le HTML, la langue inconnue retombe sur l’anglais', () => {
    expect(renderMail('password_reset', 'fr', { name: '<b>Jo</b>', link: 'https://x.test/#reset=a' }).html).toContain('&#60;b&#62;Jo')
    expect(mailLocale('es')).toBe('en')
    expect(mailLocale('it')).toBe('it')
  })
})
