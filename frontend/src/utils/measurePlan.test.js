import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const PLAN = [
  '$merge_dangerously',
  'account_kept', 'account_registered', 'account_screen_viewed', 'create_account_clicked',
  'demo_interaction', 'demo_opened',
  'display_setting_changed', 'draft_banner_answered', 'draft_banner_shown', 'duplicate_opened',
  'edits_save_failed', 'family_welcome_closed', 'gedcom_imported',
  'keep_failed', 'keep_prompt_answered', 'keep_prompt_shown',
  'memories_bulk_added', 'memory_added', 'moment_added', 'oidc_started',
  'person_added', 'portrait_added', 'portraits_bulk_placed', 'proposal_reviewed', 'proposal_sent',
  'self_ask_answered', 'self_ask_shown', 'share_copied', 'share_panel_opened', 'shared_link_opened',
  'sign_in_failed', 'signed_in', 'souvenir_picker_opened',
  'tree_create_failed', 'tree_created', 'tree_edits_saved', 'tree_interaction', 'tree_opened',
  'tree_time_spent', 'tree_viewed', 'tree_wizard_closed', 'tree_wizard_opened',
]
const FORBIDDEN_KEYS = /[{,]\s*(name|first_?name|last_?name|label|title|caption|text|comment|slug|email|url|path|place|note)\s*:/i

function sources(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.(js|jsx)$/.test(entry) && !/\.test\./.test(entry) ? [path] : []
  })
}

const calls = sources(join(import.meta.dirname, '..')).flatMap((file) => {
  const text = readFileSync(file, 'utf8')
  return [...text.matchAll(/trackAppEvent\(([^\n]*)/g)].map((match) => ({ file, line: match[1] }))
}).filter(({ line }) => !line.startsWith('eventName'))

describe('plan de mesure', () => {
  it('chaque évènement envoyé est dans le plan', () => {
    const names = calls.flatMap(({ line }) => {
      const direct = line.match(/^'([a-z_$]+)'/)
      if (direct) return [direct[1]]
      const choice = line.match(/^[^,']*\?\s*'([a-z_]+)'\s*:\s*'([a-z_]+)'/)
      return choice ? [choice[1], choice[2]] : ['dynamique']
    })
    expect(names.length).toBeGreaterThan(40)
    for (const name of names) expect(PLAN).toContain(name)
  })

  it('aucun évènement ne porte de texte de l’arbre', () => {
    for (const { file, line } of calls) expect(`${file}: ${line}`).not.toMatch(FORBIDDEN_KEYS)
  })
})
