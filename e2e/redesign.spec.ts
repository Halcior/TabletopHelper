import { expect, test } from '@playwright/test'
import { importTestArmy, phone, selectPanel } from './helpers'
import { seedDesignBattles } from './ui2Fixtures'

test('phone shortcuts retain the correct player, card and marker identity', async ({ browser }) => {
  const { context, page } = await phone(browser)
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await importTestArmy(page)
    const { ffa } = await seedDesignBattles(page)
    await page.goto(`/battle/${ffa}`)
    const cp = page.locator('.score-card--player-0 .score-card__metric--cp')
    await expect(cp).toHaveAccessibleName('Command points for Custodes: 5 CP')
    await page.getByRole('button', { name: 'Gain 1 CP for Custodes' }).tap()
    await expect(cp).toHaveAccessibleName('Command points for Custodes: 6 CP')
    await page.locator('.quick-undo').tap()
    await expect(cp).toHaveAccessibleName('Command points for Custodes: 5 CP')
    await expect(page.locator('.battle-focus__missions button')).toHaveCount(2)
    const shortcut = page.locator('button.mission-brief').filter({ hasText: 'Plunder' })
    await expect(shortcut).toBeInViewport({ ratio: 1 })
    await shortcut.press('Enter')
    const mission = page.locator('[data-secondary-id="OFFICIAL_PLUNDER"]:visible')
    await expect(mission).toBeFocused()
    await expect(mission.locator('h3')).toBeInViewport({ ratio: 1 })
    await selectPanel(page, 'objectives')
    const nodes = page.locator('.objective-node')
    await expect(nodes).toHaveCount(7)
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(page.locator('.objective-label')).toHaveCount(0)
      const labels = await nodes.locator('.objective-node__symbol').allTextContents()
      expect(labels.sort()).toEqual(['A', 'AB', 'AC', 'B', 'BC', 'C', 'CTR'])
      for (const node of await nodes.all()) {
        await expect(node).toBeInViewport({ ratio: 1 })
        const box = await node.boundingBox()
        expect(box!.width).toBeGreaterThanOrEqual(44)
        expect(box!.height).toBeGreaterThanOrEqual(44)
      }
    }
    await page.locator('[data-objective-id="AB-NEUTRAL"].objective-node').tap()
    await expect(page.getByRole('region', { name: 'Objective controls for AB-NEUTRAL' })).toBeVisible()
  } finally {
    await context.close()
  }
})
