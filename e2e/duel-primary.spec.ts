import { selectPanel, setupBattlefield, setupCommanders, setupRules } from './helpers'
import { expect, test } from '@playwright/test'
import { dismissSecondaryReveal, importTestArmy, phone } from './helpers'

test('official duel selects asymmetric matrix cards and scores the first turn', async ({ browser }) => {
  const { context, page } = await phone(browser)
  try {
    await importTestArmy(page)
    await setupRules(page)
    await setupCommanders(page)
    await expect(page.getByRole('combobox', { name: 'Force Disposition' })).toHaveCount(2)
    await expect(page.getByText('Your Primary:')).toHaveCount(2)
    await expect(page.getByText('Immovable Object')).toBeVisible()
    await expect(page.getByText('Unstoppable Force')).toBeVisible()
    await setupBattlefield(page)
    await page.getByLabel('Guidance level').selectOption('fast')
    await setupBattlefield(page)
    await page.getByRole('button', { name: 'Start locally' }).click()
    await expect(page).toHaveURL(/\/battle\//)
    await expect(page.getByRole('button', { name: 'Keep cards', exact: true })).toBeVisible()
    await dismissSecondaryReveal(page)
    await expect(page.locator('.ruleset-label').first()).toHaveText('Chapter Approved Duel 1v1')
    await expect(page.locator('.duel-primary-panel').first()).toContainText('Immovable Object')
    await selectPanel(page, 'objectives')
    await page.getByRole('button', { name: 'List', exact: true }).click()
    // Event Companion v1.3 p12 has two central and two expansion glyphs.
    await expect(page.locator('.objective-card')).toHaveCount(6)
    await selectPanel(page, 'overview')
    for (let phase = 0; phase < 6; phase += 1) await page.locator('.next-phase').click()
    await expect(page.getByRole('heading', { name: 'End Turn · Chapter Approved' })).toBeVisible()
    await page.locator('.duel-primary-condition').filter({ hasText: 'Control at least one central objective.' }).getByRole('checkbox').check()
    await page.getByRole('button', { name: /Confirm end of turn · \+3 VP/ }).click()
    await expect(page.locator('.secondary-turn-review .duel-primary-panel')).toContainText('Reviewed · +3 VP')
    for (const button of await page.getByRole('button', { name: /Finished reviewing .* turn/ }).all()) await button.click()
    await page.getByRole('button', { name: /End turn →/ }).click()
    await expect(page.locator('.duel-primary-panel').first()).toContainText('Unstoppable Force')
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
  } finally { await context.close() }
})

test('Strategic Commander is confirmed separately from Core CP on a phone', async ({ browser }) => {
  const { context, page } = await phone(browser)
  try {
    await importTestArmy(page)
    await setupCommanders(page)
    await page.getByRole('combobox', { name: 'Force Disposition' }).nth(1).selectOption('disruption')
    await setupBattlefield(page)
    await page.getByRole('button', { name: 'Start locally' }).click()
    await expect(page.getByRole('button', { name: 'Keep cards', exact: true })).toBeVisible()
    await dismissSecondaryReveal(page)
    await expect(page.locator('.duel-primary-panel').first()).toContainText('before the December 2026 update')
    const bonus = page.getByRole('button', { name: 'Confirm Strategic Commander · +1 CP' })
    if (!await bonus.isVisible()) await page.locator('summary').filter({ hasText: 'Check Strategic Commander' }).click()
    await bonus.click()
    await expect(bonus).toHaveCount(0)
    await page.getByRole('button', { name: '+1 CP for both sides', exact: true }).click()
    await expect(page.locator('.score-card__metric--cp strong')).toHaveText(['2', '1'])
    await page.reload()
    await expect(page.locator('.score-card__metric--cp strong')).toHaveText(['2', '1'])
    await expect(bonus).toHaveCount(0)
  } finally { await context.close() }
})
