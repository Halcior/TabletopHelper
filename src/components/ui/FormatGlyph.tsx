import type { CauldronMode } from '../../rulesets/cauldronFFA3/types'

/** One inward-pointing pennant per commander. Allies face the same direction. */
export function FormatGlyph({ mode }: { mode: CauldronMode }) {
  const formations = mode === 'duel'
    ? [[18, 30, 0, 0], [78, 30, 180, 1]]
    : mode === 'ffa3'
      ? [[48, 12, 90, 0], [22, 43, -30, 1], [74, 43, 210, 2]]
      : [[18, 16, 0, 0], [18, 44, 0, 0], [78, 16, 180, 1], [78, 44, 180, 1]]
  return <svg className="formation" viewBox="0 0 96 60" fill="none" aria-hidden="true" focusable="false">
    <g stroke="currentColor">
      <path d="M48 4v52M4 30h88" opacity=".32" strokeDasharray="2 3" />
      <circle cx="48" cy="30" r="21.5" opacity=".32" />
      <path d="m48 24 6 6-6 6-6-6Z" />
    </g>
    {formations.map(([x, y, angle, side], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`} style={{ color: `var(--player-${side})` }}>
      <path d="M-9-11 11 0-9 11l4-11Z" fill="currentColor" />
      <path d="m-13-8 3 8-3 8" stroke="currentColor" strokeWidth="2" />
    </g>)}
  </svg>
}
