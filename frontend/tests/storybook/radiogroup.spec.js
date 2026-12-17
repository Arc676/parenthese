import { expect, test } from '@playwright/test'

test('arrow keys move the choice, and each option is a 44 px target', async ({ page }) => {
  await page.goto('/iframe.html?id=components-radiogroup--selected&viewMode=story')
  const group = page.getByRole('radiogroup', { name: 'Précision de la date' })
  await group.waitFor()
  await expect(group.getByRole('radio', { name: 'Vers' })).toBeChecked()

  await group.getByRole('radio', { name: 'Vers' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(group.getByRole('radio', { name: 'Avant' })).toBeChecked()
  await expect(group.getByRole('radio', { name: 'Avant' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(group.getByRole('radio', { name: 'Exacte' })).toBeChecked()

  const outline = await group.getByRole('radio', { name: 'Exacte' }).evaluate((el) => getComputedStyle(el).outlineStyle)
  expect(outline).not.toBe('none')

  for (const box of await page.locator('.pz-radio').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
    expect(box).toBeGreaterThanOrEqual(44)
  }
})

test('a disabled option is skipped by the arrow keys', async ({ page }) => {
  await page.goto('/iframe.html?id=components-radiogroup--option-disabled&viewMode=story')
  const group = page.getByRole('radiogroup')
  await group.getByRole('radio', { name: /Lecture/ }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(group.getByRole('radio', { name: /Contribution/ })).toBeChecked()
  await page.keyboard.press('ArrowDown')
  await expect(group.getByRole('radio', { name: /Lecture/ })).toBeChecked()
})
