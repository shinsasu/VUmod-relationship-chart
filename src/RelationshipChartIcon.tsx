import type { JSX } from 'react'

const MARK = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true
} as const

/** Network-graph icon for the Bunnyboard navigation rail and page seal. */
export function RelationshipChartIcon(): JSX.Element {
  return (
    <svg {...MARK}>
      <circle cx="12" cy="5" r="2.5" />
      <circle cx="5.5" cy="18" r="2.5" />
      <circle cx="18.5" cy="18" r="2.5" />
      <path d="M10.4 7 7 15.8" />
      <path d="M13.6 7 17 15.8" />
      <path d="M8 18h8" />
    </svg>
  )
}
