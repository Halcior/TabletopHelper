import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it } from 'vitest'
import { OFFICIAL_SOURCES } from '../../domain/battlefield/layouts'
import { useLocale } from '../../features/i18n/locale'
import { OfficialRulesNotice } from './OfficialRulesNotice'

afterEach(() => { useLocale.setState({ locale: 'en' }) })

it('shows the pinned battlefield catalogue and marks December changes as a preview in Polish', () => {
  useLocale.setState({ locale: 'pl' })
  const html = renderToStaticMarkup(<OfficialRulesNotice doubles={false} />)
  expect(html).toContain(`Katalog map · <a href="${OFFICIAL_SOURCES.event.url}"`)
  expect(html).toContain(`Event Companion v${OFFICIAL_SOURCES.event.version}`)
  expect(html).not.toContain(OFFICIAL_SOURCES.doubles.url)
  expect(html).toContain('Sprawdź punkty jednostek')
  expect(html).toContain('Zapowiedź grudniowych zmian GW')
})

it('links the separate Doubles document without replacing the map reference', () => {
  const html = renderToStaticMarkup(<OfficialRulesNotice doubles />)
  expect(html).toContain(OFFICIAL_SOURCES.event.url)
  expect(html).toContain(OFFICIAL_SOURCES.doubles.url)
  expect(html).toContain(`GW Doubles v${OFFICIAL_SOURCES.doubles.version}`)
})
