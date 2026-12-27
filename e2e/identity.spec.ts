import { test,expect } from '@playwright/test'
import { importTestArmy, selectPanel, setupBattlefield, setupCommanders } from './helpers'

test('optional heraldry starts the same local game', async({page})=>{
  await importTestArmy(page)
  await setupBattlefield(page)
  await page.getByRole('button',{name:'Battle preview'}).click()
  await expect(page.locator('.muster article')).toHaveCount(2)
  await page.locator('.muster .button--gold').click()
  await expect(page.locator('.score-card')).toHaveCount(2)
})

// Synthetic design fixtures only. The fourth seat is rendered in isolation.
test('identity presentation at phone and desktop sizes',async({page})=>{
  test.setTimeout(150000)
  await importTestArmy(page)
  const capture=async(name:string)=>{
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.closest('.standard')).map(i=>i.decode().catch(()=>{})))})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
    if(process.env.CAPTURE_V7)await page.screenshot({path:'/tmp/v7/'+name+'.jpg',quality:90,animations:'disabled'})
  }
  await page.setViewportSize({width:1400,height:950})
  await page.evaluate(async()=>{
    const {listArmies,saveBattle,saveArmy}=await import('/src/persistence/database.ts')
    const {createCauldronGame}=await import('/src/rulesets/cauldronFFA3/session.ts')
    const {dispatchBattleEvents}=await import('/src/domain/battle/engine.ts')
    const source=(await listArmies())[0].army
    const armies=['Aeldari','Necrons','Adeptus Custodes','World Eaters'].map((faction,i)=>({
      ...source,id:'demo'+i,faction,name:['Sons of Asuryan','Silent Dynasty','Shadowkeepers','Brass Legion'][i],
      units:i===2?source.units:source.units.map(u=>({...u,name:(u.startingModels===1?['Farseer','Overlord','','Khârn the Betrayer']:['Dire Avengers','Necron Warriors','','Khorne Berzerkers'])[i]})),
      detachments:[{id:'d',name:['Battle Host','Awakened Dynasty','Shield Host','Berzerker Warband'][i]}]
    }))
    for(const army of armies)await saveArmy(army)
    for(const i of [0,2]){
      const players=armies.slice(i,i+2).map((a,j)=>({id:'side'+j,name:['Bartek','Kacper'][j],armyId:a.id,deploymentZone:'AB'[j],turnPosition:j+1,operationalPlanId:'WYNISZCZENIE',forceDisposition:j?'purge-the-foe':'take-and-hold'}))
      const duel=createCauldronGame({gameId:'identity'+i,armies:armies.slice(i,i+2),players,guidanceLevel:'fast',primaryDeck:'chapter-approved-duel',secondaryDeck:'chapter-approved',officialLayout:3})
      await saveBattle(dispatchBattleEvents(duel,[
        {type:'ROUND_STARTED',payload:{round:3}},
        {type:'PHASE_CHANGED',payload:{phase:'SHOOTING'}},
        {type:'CP_GAINED',payload:{playerId:'side0',amount:3}},
        {type:'CP_GAINED',payload:{playerId:'side1',amount:2}},
        {type:'SCORE_ADJUSTED',payload:{playerId:'side0',category:'primary',delta:24}},
        {type:'SCORE_ADJUSTED',payload:{playerId:'side1',category:'primary',delta:19}},
        {type:'OBJECTIVE_CONTROL_CHANGED',payload:{objectiveId:'A-HOME',controllerPlayerId:'side0'}},
        {type:'UNIT_MODEL_DESTROYED',payload:{playerId:'side0',unitId:source.units.find(u=>u.startingModels>1).id,amount:1,destroyedByPlayerId:'side1',attackerUnitId:source.units[0].id}}
      ]))
    }
    const {preview}=await import('/e2e/musterFixture.tsx')
    preview(armies)
  })
  await expect(page.locator('.muster article')).toHaveCount(4)
  await capture('ffa4')
  await page.locator('.muster button').click()
  await page.evaluate(async()=>{const {fourScores}=await import('/e2e/musterFixture.tsx');await fourScores()})
  await expect(page.locator('.score-card')).toHaveCount(4)
  await capture('ffa4-scores')
  await page.reload()
  await setupCommanders(page)
  for(const i of [0,1])await page.locator('#commander-'+i+'-army').selectOption('demo'+i)
  await setupBattlefield(page)
  await page.getByRole('button',{name:'Battle preview'}).click()
  await expect(page.locator('.muster article')).toHaveCount(2)
  await capture('muster')
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:width===390?844:960})
    for(const i of [0,2]){
      await page.goto('/battle/identity'+i)
      await expect(page.locator('.score-card')).toHaveCount(2)
      await capture('duel'+i+'-'+width)
    }
    for(const tab of ['army','objectives','log','report'] as const){
      await selectPanel(page,tab)
      if(tab==='army')await page.locator('.army-player-tabs button').first().click()
      const target=page.locator(({army:'.unit-grid',objectives:'.battlefield-canvas',log:'.chronicle-timeline',report:'.report-ranking'})[tab]).first()
      await expect(target).toBeVisible()
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
      await target.evaluate(el=>window.scrollBy({top:el.getBoundingClientRect().top-135,behavior:'instant'}))
      await capture(tab+'-'+width)
      if(tab==='report' && width===1440){
        const pdf=await page.pdf({format:'A4'})
        expect(pdf.length).toBeGreaterThan(10000)
      }
    }
  }
})

test('display choices persist and performance retains controls without banner requests',async({page})=>{
  await importTestArmy(page)
  await setupBattlefield(page)
  await page.getByRole('button',{name:'Start locally'}).click()
  await page.getByRole('button',{name:'Keep cards'}).click()
  await selectPanel(page,'army')
  await page.locator('.visual-preferences summary').click()
  const mode=page.getByLabel('Display mode')
  await mode.selectOption('compact')
  await expect(page.locator('.army-banner,.standard')).toHaveCount(0)
  await mode.selectOption('performance')
  const images:string[]=[]
  page.on('request',req=>{if(req.url().includes('/faction-art/'))images.push(req.url())})
  await page.reload()
  await expect(page.locator('[data-mode=performance] .score-card')).toHaveCount(2)
  await expect(page.locator('.score-card button').first()).toBeVisible()
  expect(images).toEqual([])
})

test('completed report is visible in print media',async({page})=>{
  await importTestArmy(page)
  await setupBattlefield(page)
  await page.getByRole('button',{name:'Start locally'}).click()
  await expect(page.locator('.score-card')).toHaveCount(2)
  await page.evaluate(async()=>{
    const {getBattle,saveBattle}=await import('/src/persistence/database.ts')
    const {dispatchBattleEvents}=await import('/src/domain/battle/engine.ts')
    const session=await getBattle(location.pathname.split('/').pop())
    await saveBattle(dispatchBattleEvents(session,[
      {type:'SCORE_ADJUSTED',payload:{playerId:session.state.turnOrder[0],category:'primary',delta:5}},
      {type:'GAME_ENDED',payload:{}}
    ]))
  })
  await page.reload()
  await page.getByRole('button',{name:'View Battle Report'}).click()
  await page.emulateMedia({media:'print'})
  await expect(page.locator('.terminal-report .report-ranking')).toBeVisible()
  await expect(page.locator('.terminal-report .score-history')).toBeVisible()
  expect((await page.pdf({format:'A4'})).length).toBeGreaterThan(10000)
})
