import { OFFICIAL_SOURCES } from '../../domain/battlefield/layouts'
import { t } from '../../features/i18n/locale'
import { GW_DECEMBER_PREVIEW_URL, GW_MFM_URL } from '../../rulesets/rulesSource'

/** These are catalogue references, independent of any saved battle's map revision. */
export function OfficialRulesNotice({ doubles }: { doubles: boolean }) {
  const sources = OFFICIAL_SOURCES
  return <div className="official-rules-notice">
    <p>{t('Map catalogue')} · <a href={sources.event.url} target="_blank" rel="noreferrer">Event Companion v{sources.event.version}</a>
      {doubles && <> · <a href={sources.doubles.url} target="_blank" rel="noreferrer">GW Doubles v{sources.doubles.version}</a></>}
    </p>
    <p>{t('Check unit points, detachment costs (DP) and available Force Dispositions in the')}{' '}
      <a href={GW_MFM_URL} target="_blank" rel="noreferrer">Munitorum Field Manual</a>.{' '}
      <a href={GW_DECEMBER_PREVIEW_URL} target="_blank" rel="noreferrer">{t('December rules preview')}</a>
    </p>
  </div>
}
