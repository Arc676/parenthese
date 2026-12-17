export const MAIL_LOCALES = ['fr', 'en', 'de', 'it', 'zh'] as const
export type MailLocale = (typeof MAIL_LOCALES)[number]

export function mailLocale(value: unknown): MailLocale {
  return MAIL_LOCALES.includes(value as MailLocale) ? (value as MailLocale) : 'en'
}

type Texts = {
  subject: string
  hello: string
  helloName: string
  lines: string[]
  button?: string
  foot: string
}

const PASSWORD_RESET: Record<MailLocale, Texts> = {
  fr: {
    subject: 'Choisir un nouveau mot de passe',
    hello: 'Bonjour,',
    helloName: 'Bonjour {name},',
    lines: ['Voici le lien pour choisir un nouveau mot de passe Parenthèse. Il marche 30 minutes, une seule fois.'],
    button: 'Choisir un nouveau mot de passe',
    foot: "Ce n'est pas vous ? Ne faites rien, votre mot de passe ne change pas.",
  },
  en: {
    subject: 'Choose a new password',
    hello: 'Hello,',
    helloName: 'Hello {name},',
    lines: ['Here is the link to choose a new Parenthèse password. It works for 30 minutes, once.'],
    button: 'Choose a new password',
    foot: "Wasn't you? Do nothing, your password stays the same.",
  },
  de: {
    subject: 'Neues Passwort wählen',
    hello: 'Hallo,',
    helloName: 'Hallo {name},',
    lines: ['Hier ist der Link, um ein neues Parenthèse-Passwort zu wählen. Er gilt 30 Minuten und nur einmal.'],
    button: 'Neues Passwort wählen',
    foot: 'Das waren nicht Sie? Dann tun Sie nichts, Ihr Passwort bleibt gleich.',
  },
  it: {
    subject: 'Scegli una nuova password',
    hello: 'Buongiorno,',
    helloName: 'Buongiorno {name},',
    lines: ['Ecco il link per scegliere una nuova password di Parenthèse. Funziona per 30 minuti, una sola volta.'],
    button: 'Scegli una nuova password',
    foot: 'Non sei stato tu? Non fare nulla, la tua password resta la stessa.',
  },
  zh: {
    subject: '设置新密码',
    hello: '您好，',
    helloName: '{name}，您好：',
    lines: ['这是设置 Parenthèse 新密码的链接。30 分钟内有效，只能使用一次。'],
    button: '设置新密码',
    foot: '不是您本人操作？无需理会，您的密码不会改变。',
  },
}

const PASSWORD_RESET_PROVIDER: Record<MailLocale, Texts> = {
  fr: {
    subject: 'Votre compte Parenthèse',
    hello: 'Bonjour,',
    helloName: 'Bonjour {name},',
    lines: ["Votre compte n'a pas de mot de passe : il s'ouvre avec « Continuer avec {provider} »."],
    foot: "Ce n'est pas vous ? Ne faites rien.",
  },
  en: {
    subject: 'Your Parenthèse account',
    hello: 'Hello,',
    helloName: 'Hello {name},',
    lines: ['Your account has no password: it opens with “Continue with {provider}”.'],
    foot: "Wasn't you? Do nothing.",
  },
  de: {
    subject: 'Ihr Parenthèse-Konto',
    hello: 'Hallo,',
    helloName: 'Hallo {name},',
    lines: ['Ihr Konto hat kein Passwort: Es öffnet sich mit „Weiter mit {provider}“.'],
    foot: 'Das waren nicht Sie? Dann tun Sie nichts.',
  },
  it: {
    subject: 'Il tuo account Parenthèse',
    hello: 'Buongiorno,',
    helloName: 'Buongiorno {name},',
    lines: ['Il tuo account non ha una password: si apre con «Continua con {provider}».'],
    foot: 'Non sei stato tu? Non fare nulla.',
  },
  zh: {
    subject: '您的 Parenthèse 账户',
    hello: '您好，',
    helloName: '{name}，您好：',
    lines: ['您的账户没有密码：请使用“通过 {provider} 继续”登录。'],
    foot: '不是您本人操作？无需理会。',
  },
}

export const MAIL_TEMPLATES = {
  password_reset: PASSWORD_RESET,
  password_reset_provider: PASSWORD_RESET_PROVIDER,
}

export type MailTemplateName = keyof typeof MAIL_TEMPLATES
export type MailVars = { name?: string | null; link?: string; provider?: string }
export type RenderedMail = { subject: string; text: string; html: string }

function fill(text: string, vars: MailVars): string {
  return text.replace(/\{(\w+)\}/g, (match, key: keyof MailVars) => (vars[key] ? String(vars[key]) : match))
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

export function renderMail(template: MailTemplateName, locale: MailLocale, vars: MailVars): RenderedMail {
  const texts = MAIL_TEMPLATES[template][locale]
  const hello = vars.name ? fill(texts.helloName, vars) : texts.hello
  const lines = texts.lines.map((line) => fill(line, vars))
  const button = texts.button && vars.link ? { label: texts.button, href: vars.link } : null

  const text = [hello, '', ...lines, ...(button ? ['', button.href] : []), '', texts.foot].join('\n')

  const paragraph = (value: string) => `<p style="margin:0 0 16px">${escapeHtml(value)}</p>`
  const html = `<!DOCTYPE html>
<html lang="${locale}">
<body style="margin:0;padding:32px 16px;background:#fbfaf7;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55;color:#2a2622">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #ebe6df;border-radius:16px;padding:32px 28px">
<p style="margin:0 0 24px;font-family:Georgia,'Times New Roman',serif;font-size:22px">Parenthèse</p>
${paragraph(hello)}
${lines.map(paragraph).join('\n')}
${button ? `<p style="margin:24px 0"><a href="${escapeHtml(button.href)}" style="display:inline-block;background:#2a2622;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">${escapeHtml(button.label)}</a></p>` : ''}
<p style="margin:24px 0 0;font-size:14px;color:#4f4841">${escapeHtml(texts.foot)}</p>
</div>
</body>
</html>`

  return { subject: texts.subject, text, html }
}
