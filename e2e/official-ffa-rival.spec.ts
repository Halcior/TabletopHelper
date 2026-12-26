import { shareExistingBattle } from './helpers'
import { setupBattlefield, setupRules } from './helpers'
import { expect, test, type Page } from '@playwright/test'
import { dismissSecondaryReveal, importTestArmy, phone, scoreCard } from './helpers'
import { MockSupabase } from './mockSupabase'

async function join(page: Page, roomCode: string, seat: string) {
  await page.goto(`/shared?room=${roomCode}`)
  await page.locator(`input[name="shared-seat"][value="${seat}"]`).check()
  await page.getByRole('button', { name: 'Join lobby' }).click()
}

async function endTacticalTurn(owner: Page, phones: Page[], name: string, last = false) {
  // The other commander's name can already appear as Current Rival before handoff.
  await expect(owner.locator('.battle-turn__mobile-meta strong')).toHaveText(`Active: ${name}`)
  await expect(owner.locator('.phase-step--current strong')).toHaveText('Command')
  await expect(owner.getByRole('button', { name: 'Keep cards', exact: true })).toBeVisible()
  await dismissSecondaryReveal(owner)
  for (let index = 0; index < 6; index += 1) await owner.locator('.next-phase').click()
  await expect(owner.getByRole('heading', { name: 'End Turn Review' })).toBeVisible()
  for (const page of phones) await expect(page.locator('.phase-step--current strong')).toHaveText('End')
  const kills = owner.getByLabel('Current Rival units destroyed this turn', { exact: true })
  if (await kills.isVisible()) {
    await kills.fill('1')
    const losses = owner.getByLabel('Own units destroyed by current Rival since your previous turn', { exact: true })
    if (await losses.isVisible()) await losses.fill('0')
  }
  // The inactive overview keeps its drafts mounted during end-turn review.
  // Check every active card in the visible review, including the second card.
  const review = owner.locator('.secondary-turn-review:visible')
  const discards = review.getByRole('checkbox', { name: 'Discard at the end of this turn', exact: true })
  const count = await review.locator('.official-secondary-panel [data-secondary-id]').count()
  expect(count).toBeGreaterThan(0)
  await expect(discards).toHaveCount(count)
  for (let index = 0; index < count; index += 1) await discards.nth(index).check()
  if (count > 0) await owner.getByRole('button', { name: /^Discard \d+ card\(s\) · gain 1 CP$/ }).click()
  for (const page of phones) {
    const acknowledge = page.getByRole('button', { name: `Finished reviewing ${name}’s turn · no more cards to score`, exact: true })
    if (await acknowledge.isVisible()) await acknowledge.click()
  }
  await expect(owner.getByText('Secondary review pending', { exact: true })).toBeHidden()
  await owner.getByRole('button', { name: 'Apply Primary scoring', exact: true }).click()
  const finish = owner.getByRole('button', { name: last ? 'Continue to Battle Round review' : /End turn →/ })
  await expect(finish).toBeEnabled()
  await finish.click()
  if (last) await owner.getByRole('button', { name: 'Confirm end round', exact: true }).click()
}

test('three Tactical phones keep Primary Rival scopes after turn handoffs, round rotation and reload', async ({ browser }) => {
  test.setTimeout(90_000)
  const backend = new MockSupabase()
  const alpha = await phone(browser, backend)
  const bravo = await phone(browser, backend)
  const charlie = await phone(browser, backend)
  const pages = [alpha.page, bravo.page, charlie.page]
  try {
    await importTestArmy(alpha.page)
    await alpha.page.getByRole('button', { name: /FFA 3/ }).click()
    await setupRules(alpha.page)
    await setupRules(alpha.page)
    await setupRules(alpha.page)
    await alpha.page.getByLabel('FFA scoring profile').selectOption('balanced-v1')
    await alpha.page.getByLabel('Secondary strategy').selectOption('tactical')
    await setupBattlefield(alpha.page)
    await alpha.page.getByLabel('Guidance level').selectOption('fast')
    await expect(alpha.page.getByLabel('Objective layout')).toHaveValue('expanded-7')
    await setupBattlefield(alpha.page)
    await shareExistingBattle(alpha.page)
    const code = (await alpha.page.locator('.shared-room-focus__code strong').textContent())!.trim()
    await join(bravo.page, code, 'player-b')
    await join(charlie.page, code, 'player-c')
    for (const page of pages) await page.getByRole('button', { name: 'I am ready' }).click()
    await alpha.page.getByRole('button', { name: 'Start battle' }).click()
    for (const page of pages) await expect(page).toHaveURL(/\/battle\//)
    const oddRivals = ['Player II', 'Player III', 'Player I']
    for (const [index, page] of pages.entries()) {
      await expect(page.locator('.ruleset-label').nth(1)).toHaveText('Chapter Approved · Tactical')
      await expect(page.locator('.official-primary-panel .current-rival').first()).toContainText(`Adeptus Custodes — ${oddRivals[index]}`)
      await expect(page.locator('.official-primary-panel .current-rival').first()).toContainText('Current Rival — Round 1')
      await expect(page.getByRole('status', { name: 'Rival rotation' })).toBeHidden()
      expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
    }

    await endTacticalTurn(alpha.page, pages, 'Player I')
    await expect(bravo.page.locator('.battle-turn__mobile-meta strong')).toHaveText('Active: Player II')
    await endTacticalTurn(bravo.page, pages, 'Player II')
    for (const page of pages) await expect(scoreCard(page, 'Player II').locator('.score-card__numbers strong').first()).toHaveText('3')
    await endTacticalTurn(charlie.page, pages, 'Player III', true)
    const evenRivals = ['Player III', 'Player I', 'Player II']
    for (const [index, page] of pages.entries()) {
      await expect(page.locator('.official-primary-panel .current-rival').first()).toContainText(`Adeptus Custodes — ${evenRivals[index]}`)
      await expect(page.locator('.official-primary-panel .current-rival').first()).toContainText('Current Rival — Round 2')
      await expect(page.getByRole('status', { name: 'Rival rotation' })).toContainText(`Adeptus Custodes — ${evenRivals[index]}`)
    }
    await bravo.page.reload()
    await expect(bravo.page.getByRole('navigation', { name: 'Battle panels' })).toBeVisible()
    await expect(bravo.page.locator('.official-primary-panel .current-rival').first()).toContainText('Adeptus Custodes — Player I')
    await expect(bravo.page.getByRole('status', { name: 'Rival rotation' })).toBeHidden()
    await expect(scoreCard(bravo.page, 'Player II').locator('.score-card__numbers strong').first()).toHaveText('3')
    await endTacticalTurn(alpha.page, pages, 'Player I')
    // Cards received over the shared event stream must display their own saved
    // scope, including timing-only rivals, rather than the active player's rival.
    const expectedScopes = await bravo.page.evaluate(async () => {
      const storePath = '/src/stores/battleStore.ts'
      const secondaryPath = '/src/rulesets/cauldronFFA3/secondary.ts'
      const definitionPath = '/src/rulesets/cauldronFFA3/officialSecondaryDefinitions.ts'
      const { useBattleStore } = await import(storePath)
      const { getSecondaryState } = await import(secondaryPath)
      const { OFFICIAL_SECONDARY_BY_ID } = await import(definitionPath)
      const session = useBattleStore.getState().session
      return getSecondaryState(session)['player-b'].active.map((card: { cardId: string; secondaryRivalPlayerId?: string }) => {
        const definition = OFFICIAL_SECONDARY_BY_ID[card.cardId]
        return definition.enemyScope === 'rival'
          ? `Target Rival: Adeptus Custodes — ${session.state.players[card.secondaryRivalPlayerId!].name}`
          : definition.enemyScope === 'all-enemies' ? 'ALL ENEMIES' : 'BATTLEFIELD OBJECTIVE'
      })
    })
    await expect(bravo.page.locator('.official-secondary-panel').first().locator('.secondary-scope__label')).toHaveText(expectedScopes)
    await endTacticalTurn(bravo.page, pages, 'Player II')
    for (const page of pages) await expect(scoreCard(page, 'Player II').locator('.score-card__numbers strong').first()).toHaveText('10')
    if (process.env.CAPTURE_UI === '1') await bravo.page.screenshot({ path: 'test-results/visual-ffa-current-rival.png', fullPage: true })
  } finally {
    await Promise.all([alpha.context.close(), bravo.context.close(), charlie.context.close()])
  }
})
