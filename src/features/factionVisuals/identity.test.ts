import {describe,expect,it} from 'vitest'
import type {Army} from '../../domain/army/types'
import {portraitFor} from './assets'
import {mediaKey} from './media'
import {validatePreferences} from './preferences'
import {factionThemes,identity} from './themes'
import {factionSigilPaths} from './FactionSigil'

describe('Command deck',()=>{
  it('resolves a vector symbol and trim for every presentation, including unknown armies',()=>{
    for(const theme of factionThemes){
      const config=identity(theme)
      expect(factionSigilPaths[config.monochrome]).toBeDefined()
      expect(config.ornament).toMatch(/^M/)
      expect(config.gradient).toContain(theme.surface)
    }
  })
  it('keeps old custom settings on upgrade and validates density independently',()=>{
    expect(validatePreferences({appearance:'custom'})).toMatchObject({appearance:'custom',mode:'tactical'})
    for(const mode of ['performance','compact','tactical'])expect(validatePreferences({mode}).mode).toBe(mode)
    expect(validatePreferences({mode:'turbo'}).mode).toBe('tactical')
  })
  it('keeps emblems out of the banner and unit namespaces',()=>{
    const army={id:'army'} as Army
    expect(mediaKey(army,undefined,true)).not.toBe(mediaKey(army))
    expect(JSON.parse(mediaKey(army,undefined,true))[1]).toBe('emblem')
  })
  it('requires an exact faction and normalized full alias for a local model',()=>{
    const asset={factionId:'aeldari',names:['Windriders','Wind Riders'],path:'/assets/units/wind.webp' as const,source:'test',terms:'fixture'}
    expect(portraitFor('aeldari','Wind-Riders',[asset])).toBe(asset)
    expect(portraitFor('necrons','Windriders',[asset])).toBeUndefined()
    expect(portraitFor('aeldari','Windriders leader',[asset])).toBeUndefined()
  })
})
