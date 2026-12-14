import { test, expect, type Locator } from '@playwright/test'
import {
  setupBattlefield,
  setupRules,
  setupCommanders,
  importTestArmy,
  selectPanel,
} from '../../e2e/helpers'
import fs from 'node:fs/promises'

// Drive the UI for all game actions. Read the store solely to verify the event log.
test.use({
  locale: 'en-GB',
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})
for (const mode of ['duel', 'doubles', 'ffa'] as const) {
  test(`${mode} · five rounds and a mid-game reload`, async ({
    page: p,
  }, info) => {
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(String(e)))
    const button = (name: string | RegExp) =>
      p.getByRole('button', { name, exact: typeof name === 'string' })
    const screenshot = (suffix: string) =>
      p.screenshot({
        path: info.outputPath(mode + '-' + suffix + '.png'),
        animations: 'disabled',
      })
    const check = (condition: boolean, reason: string) =>
      expect(condition, reason).toBe(true)
    const getState = async () =>
      await p.evaluate(async () => {
        const store = (
          await import('/src/stores/battleStore.ts')
        ).useBattleStore.getState()
        const {
          round,
          maxRounds,
          phase,
          status,
          activePlayerId,
          turnOrder,
          players,
          events,
        } = store.session.state
        return {
          round,
          maxRounds,
          phase,
          status,
          activePlayerId,
          turnOrder,
          scores: turnOrder.map((i) => players[i].score),
          cp: turnOrder.map((i) => players[i].cp),
          total: events.length,
          event: events.at(-1)?.type,
          err: store.error,
        }
      })

    const turns: Array<{
      prev: Awaited<ReturnType<typeof getState>>
      phases: string[]
      next: Awaited<ReturnType<typeof getState>>
    }> = []
    const first = (locator: Locator) => locator.first().isVisible()
    const actAll = async (locator: Locator, cap = 6) => {
      let clicks = 0
      while (await first(locator)) {
        check(clicks++ < cap, 'repeating action')
        await locator.first().click()
      }
    }
    await importTestArmy(p)
    if (mode === 'doubles') await button(/Doubles 2v2/).click()
    if (mode === 'ffa') await button(/FFA 3/).click()
    if (mode === 'ffa') await setupRules(p)
    else await setupCommanders(p)
    const pickers = p.getByRole('combobox', {
      name: 'Secondary strategy',
      exact: true,
    })
    await expect(pickers).toHaveCount(mode === 'ffa' ? 1 : 2, {
      timeout: 15000,
    })
    for (const picker of await pickers.all()) await picker.selectOption('fixed')
    for (const picker of await pickers.all())
      await expect(picker).toHaveValue('fixed')
    await setupBattlefield(p)
    await p.getByLabel('Guidance level').selectOption('fast')
    await button('Start locally').click()
    await button('Keep cards').waitFor({ timeout: 60000 })
    await button('Keep cards').click()
    const init = await getState()
    const n = mode === 'ffa' ? 3 : 2
    await expect(p.locator('.official-secondary-panel').first()).toContainText(
      'Fixed',
    )
    check(init.maxRounds === 5 && init.turnOrder.length === n, 'invalid setup')
    await screenshot('start')
    const plus = button(/^Gain 1 CP/).first()
    await plus.click()
    check((await getState()).cp[0] === init.cp[0] + 1, 'gain cp')
    for (const [name, expected] of [
      ['Undo last action', 0],
      ['Redo action', 1],
    ] as const) {
      if (name === 'Undo last action') await p.locator('.quick-undo').tap()
      else {
        await button('Open battle menu').click()
        await p.getByRole('menuitem', { name, exact: true }).click()
      }
      check((await getState()).cp[0] === init.cp[0] + expected, name)
    }
    await selectPanel(p, 'objectives')
    const obj = p
      .locator('.objective-node[data-objective-id^="CENTER"]')
      .first()
    await obj.click()
    const control = p.getByRole('region', { name: /Objective controls for/ })
    await control
      .getByRole('button', {
        name: mode === 'doubles' ? /^(Team Alpha|Player I)$/ : 'Player I',
        exact: true,
      })
      .click()
    check((await getState()).event === 'OBJECTIVE_CONTROL_CHANGED', 'objective')
    if (await button('Close objective controls').isVisible())
      await button('Close objective controls').click()
    await selectPanel(p, 'army')
    await button('−1 W').first().click()
    const wound = await getState()
    check(wound.total > init.total + 2, 'wound not recorded')
    await p.waitForTimeout(500)
    await p.reload()
    await p.locator('.score-card').first().waitFor()
    if (await button('Keep cards').isVisible())
      await button('Keep cards').click()
    const restored = await getState()
    check(
      restored.total === wound.total && restored.event === wound.event,
      'reload',
    )
    await selectPanel(p, 'overview')
    for (let turn = 0; turn < n * 5; turn++) {
      const prev = await getState()
      check(
        prev.round === 1 + Math.floor(turn / n) &&
          prev.activePlayerId === init.turnOrder[turn % n] &&
          prev.phase === 'COMMAND',
        'unexpected turn ' + JSON.stringify(prev),
      )
      if (await button('Keep cards').isVisible())
        await button('Keep cards').click()
      const phases: string[] = []
      for (let i = 0; i < 6; i++) {
        if (i === 0) {
          if (await button('Keep cards').isVisible())
            await button('Keep cards').click()
          await actAll(button(/^Confirm end of command phase/))
        }
        phases.push((await getState()).phase)
        if (turn === 0 || turn === n * 5 - 1)
          await p.locator('.next-phase').click()
        else await p.locator('.next-phase').press('Enter')
      }
      check(new Set(phases).size === 6, 'phases ' + phases.join(','))
      await p
        .locator('.secondary-turn-review:visible,.round-review:visible')
        .first()
        .waitFor()
      if (mode !== 'ffa') {
        if (turn === 0) {
          const central = p
            .locator('.duel-primary-condition:visible')
            .filter({ hasText: 'Control at least one central objective.' })
            .getByRole('checkbox')
          if (await first(central)) await central.first().check()
        }
        await actAll(button(/^Confirm end of turn/))
      } else {
        const kills = p.getByLabel('Current Rival units destroyed this turn', {
          exact: true,
        })
        if (await first(kills)) await kills.first().fill('1')
      }
      await actAll(button(/Finished reviewing .* turn/))
      if (mode === 'ffa') await button('Apply Primary scoring').click()
      if (turn === 0) await screenshot('review')
      const last = turn % n === n - 1
      await button(
        last ? 'Continue to Battle Round review' : /^End turn →/,
      ).click()
      if (last) {
        if (turn === n * 5 - 1) {
          await actAll(button(/^Confirm end of battle/))
          await actAll(button('Battle Ready · +10 VP'))
          await button('Confirm & end battle').click()
        } else await button('Confirm end round').click()
      }
      const next = await getState()
      turns.push({ prev, phases, next })
    }
    await button('View Battle Report').waitFor()
    const ranking = p.locator('.battle-summary__player')
    await expect(ranking).toHaveCount(n)
    if (mode === 'doubles') {
      await expect(ranking).toContainText(['Team Alpha', 'Team Bravo'])
      await expect(ranking).toContainText(['Player I + Player II', 'Player III + Player IV'])
    }
    await screenshot('finish')
    await button('View Battle Report').click()
    await p
      .getByRole('heading', { name: 'Battle Report', exact: true })
      .waitFor()
    await expect(p.locator('.terminal-report')).toBeFocused()
    await expect(
      p.getByRole('heading', { name: 'Battle Report', exact: true }),
    ).toBeInViewport()
    await screenshot('report')

    const final = await getState()
    expect(final.scores.some((s) => s.primary > 0 || s.adjustment === 10)).toBe(
      true,
    )
    expect(final).toMatchObject({
      status: 'completed',
      round: 5,
      event: 'GAME_ENDED',
      err: null,
    })
    if (mode !== 'ffa')
      expect(final.scores.every((s) => s.adjustment === 10)).toBe(true)
    expect(errors).toEqual([])
    await fs.writeFile(
      info.outputPath(mode + '.json'),
      JSON.stringify({ mode, init, turns, final, errors }, null, 2),
    )
  })
}
