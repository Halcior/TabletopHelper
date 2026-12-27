import { normalizeFaction } from './themes'

// Only reviewed, redistributable local files belong here. Private photos use mediaKey.
type PortraitAsset = {
  factionId: string
  names: string[]
  path: `/assets/units/${string}.webp`
  source: string
  terms: string
}
export const portraits: PortraitAsset[] = []
export function portraitFor(factionId:string, name:string, library=portraits) {
  const key=normalizeFaction(name)
  return library.find(asset=>asset.factionId===factionId && asset.names.some(alias=>normalizeFaction(alias)===key))
}
