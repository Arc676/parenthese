import nodemailer, { type Transporter } from 'nodemailer'

import { env } from '../config/env.js'
import { renderMail, type MailLocale, type MailTemplateName, type MailVars } from './mail-templates.js'

let transport: Transporter | null = null

export function isMailEnabled(): boolean {
  return Boolean(env.SMTP_URL && env.MAIL_FROM)
}

export function publicAppUrl(): string {
  return (env.PUBLIC_APP_URL || env.OIDC_APP_URL || env.CORS_ORIGIN[0] || '').replace(/\/$/, '')
}

export async function sendMail(to: string, template: MailTemplateName, locale: MailLocale, vars: MailVars): Promise<void> {
  transport ??= nodemailer.createTransport(env.SMTP_URL)
  const { subject, text, html } = renderMail(template, locale, vars)
  await transport.sendMail({ from: env.MAIL_FROM, to, subject, text, html })
}
