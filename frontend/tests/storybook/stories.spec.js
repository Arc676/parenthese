import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const index = JSON.parse(readFileSync(new URL('../../storybook-static/index.json', import.meta.url), 'utf8'))
const stories = Object.values(index.entries).filter((entry) => entry.type === 'story')
const blocking = new Set(['serious', 'critical'])

for (const story of stories) {
  test(story.id, async ({ page }) => {
    if (story.tags?.includes('phone')) await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(`/iframe.html?id=${story.id}&viewMode=story`)
    await page.locator('#storybook-root > *, [role="dialog"]').first().waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle')

    const { violations } = await new AxeBuilder({ page }).include('#storybook-root').include('[role="dialog"]').analyze()
    const serious = violations.filter((v) => blocking.has(v.impact)).map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`)
    expect(serious, serious.join('\n')).toEqual([])

    await expect(page).toHaveScreenshot(`${story.id}.png`, { fullPage: true })
  })
}
