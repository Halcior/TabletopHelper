import {createRoot} from 'react-dom/client'
import {Muster} from '../src/features/factionVisuals/Muster'
import type {Army} from '../src/domain/army/types'

export function preview(armies:Army[]){
  const root=createRoot(document.body.appendChild(document.createElement('div')))
  const commanders=armies.map((army,i)=>({army,name:['Bartek','Kacper','Marek','Adam'][i]}))
  root.render(<Muster commanders={commanders} close={()=>root.unmount()}/>)
}

import {Scoreboard} from '../src/components/battle/Scoreboard'
import {getBattle} from '../src/persistence/database'

// Four independent slots to stress the presentation component. Never persisted.
export async function fourScores(){
  const session=(await getBattle('identity0'))!
  const other=(await getBattle('identity2'))!
  Object.assign(session.setup.armies,other.setup.armies)
  other.setup.players.forEach((p,i)=>{
    const id='extra'+i
    const name=['Marek','Adam'][i]
    session.setup.players.push({...p,id,name})
    session.state.players[id]={...other.state.players[p.id],id,name}
    session.state.turnOrder.push(id)
  })
  const container=document.querySelector('#root')!.appendChild(document.createElement('div'))
  container.style.cssText='position:fixed;inset:0;z-index:5000;background:#101419;padding:16px;display:grid;align-content:center'
  createRoot(container).render(<div className="app-root" style={{minHeight:0}}>
    <h2>FFA / 04　·　Layout preview</h2>
    <Scoreboard session={session} dispatch={()=>{}}/>
  </div>)
}
