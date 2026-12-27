import { t as tr } from '../i18n/locale'
import { useEffect,useState } from 'react'
import { Link,useParams,useSearchParams } from 'react-router-dom'
import type { Army,UnitDefinition } from '../../domain/army/types'
import { getBattle } from '../../persistence/database'
import { getArmy } from '../armyLibrary/repository'
import { useRosterScope } from '../armyLibrary/scope'
import { ArmyBanner,UnitPortrait } from './components'
import { VisualPreferences } from './VisualPreferences'
import { mediaKey,usePhoto,savePhoto,removePhoto } from './media'
import { useVisualPreferences } from './preferences'
function PhotoEditor({army,unit,emblem=false}:{army:Army;unit?:UnitDefinition;emblem?:boolean}){
 const custom=usePhoto(mediaKey(army,unit,emblem)),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const update=useVisualPreferences(s=>s.update)
 async function change(file?:File){if(!file)return;setBusy(true);setError('');try{await savePhoto(army,file,unit,emblem);update({appearance:'custom'})}catch(e){setError(e instanceof Error?e.message:'Photo could not be saved.')}finally{setBusy(false)}}
 async function remove(){setBusy(true);setError('');try{await removePhoto(army,unit,emblem)}catch{setError('Photo could not be removed.')}finally{setBusy(false)}}
 return <article className="photo-editor"><div className="photo-editor__identity">{unit?<UnitPortrait army={army} unit={unit}/>:null}<div><h3>{emblem?tr('Faction emblem'):unit?.name??tr('Army banner')}</h3>{unit&&<small>{unit.points} {tr(" pts · ")}{unit.startingModels} {tr(" models")}</small>}</div></div>{custom&&<img className="photo-editor__preview" src={custom} alt={tr(`Saved custom photo: ${unit?.name??army.name}`, "Saved custom photo: {0}")} loading="lazy"/>}<label className="photo-upload">{emblem?tr('Change emblem'):unit?custom?tr('Change photo'):tr('Add unit photo'):tr('Change army banner')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{void change(e.target.files?.[0]);e.target.value=''}}/></label>{custom&&<button disabled={busy} onClick={()=>void remove()}>{unit?tr('Remove photo'):tr('Reset to faction default')}</button>}{busy&&<p role="status">{tr("Saving photo…")}</p>}{error&&<p role="alert">{tr(error)}</p>}</article>
}
export default function ArmyAppearance(){
 const owner=useRosterScope(s=>s.userId)
 const {armyId}=useParams(),[query]=useSearchParams(),battleId=query.get('battleId')
 const [army,setArmy]=useState<Army>(),[error,setError]=useState('')
 const {preferences,update}=useVisualPreferences()
 useEffect(()=>{let active=true;setArmy(undefined);setError('');void(async()=>{try{const saved=armyId?await getArmy(armyId):undefined;const battle=!saved&&battleId?await getBattle(battleId):undefined;const found=saved??(armyId?battle?.setup.armies[armyId]:undefined);if(active){setArmy(found);if(!found)setError('Army not found on this device.')}}catch{if(active)setError('Saved army could not be loaded.')}})();return()=>{active=false}},[armyId,battleId,owner])
 return <div className="page-shell appearance-page"><Link to={battleId?`/battle/${encodeURIComponent(battleId)}`:'/'}>← {battleId?tr('Back to battle'):tr('Army Library')}</Link><h1>{tr("Appearance & photos")}</h1><p><Link to="/faction-icons">{tr("Browse faction emblems")}</Link></p><p>{tr("Use images you have rights to. Account photos can sync with shared rosters. Emblems stay on this device. JPEG, PNG or WebP up to 12 MB and 40 MP.")}</p>{error?<p role="alert">{tr(error)}</p>:!army?<p role="status">{tr("Loading army…")}</p>:<><ArmyBanner army={army}/><VisualPreferences army={army}/><button onClick={()=>update({armies:{...preferences.armies,[army.id]:'auto'}})}>{tr("Reset army theme")}</button><PhotoEditor army={army}/><div className="photo-editor-grid">{army.units.map(unit=><PhotoEditor key={unit.id} army={army} unit={unit}/>)}</div><PhotoEditor army={army} emblem/></>}</div>
}
