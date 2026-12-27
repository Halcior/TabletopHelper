import type { Army } from '../../domain/army/types'
import { CommandDialog } from '../../components/ui/CommandDialog'
import { t } from '../i18n/locale'
import { Standard, FactionMark } from './components'
import { themeStyle } from './themes'
import { useFactionTheme, useVisualPreferences } from './preferences'

type Commander = {name:string; army?:Army; role?:string; mission?:string}

function CommanderPanel({army,name,role,mission}:Commander) {
  const theme=useFactionTheme(army)
  return <article style={themeStyle(theme)}>
    {army && <Standard army={army}/>}
    <div>
      <span className="muster-role">{role}</span>
      <FactionMark army={army}/>
      <h2>{army?.faction ?? '—'}</h2>
      <strong>{name}</strong>
      <span>{army?.name} · {army?.totalPoints ?? '—'} pts</span>
      <span>{army?.detachments.map(d=>d.name).join(' / ')}</span>
      <b>{mission}</b>
    </div>
  </article>
}

export function Muster({commanders,close,form}:{commanders:Commander[];close:()=>void;form?:string}) {
  const mode=useVisualPreferences(s=>s.preferences.mode)
  return <CommandDialog label={t('Battle preview')} onClose={close}>
    <section className="muster" data-mode={mode}>
      <header>{t('Battle preview')}　/　{commanders.length===2?'DUEL':form && commanders.length===4?'2V2':'FFA'}</header>
      <div className="muster-grid" data-count={commanders.length}>
        {commanders.map((c,i)=><CommanderPanel key={i} {...c}/>)}
      </div>
      <footer><button type="button" onClick={close}>{t('Back')}</button>
      {form && <button className="button--gold" form={form} type="submit">{t('Start locally')}</button>}</footer>
    </section>
  </CommandDialog>
}
