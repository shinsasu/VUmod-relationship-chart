import { registerHooks } from '@vx/modkit/renderer'
import { RelationshipChartPage } from './RelationshipChartPage'
import { RelationshipChartIcon } from './RelationshipChartIcon'
// Bundled as text (see scripts/build.mjs) and injected below instead of shipping a style.css.
import styles from './RelationshipChart.css'

export const MOD_ID = 'relationship-chart'

/**
 * Installs the mod's stylesheet as an inline <style>. The game serves an installed mod's
 * style.css at a version-less vxmod:// URL with no cache header, so after an update Chromium can
 * keep a stale sheet while renderer.js is new. Shipping the CSS inside renderer.js keeps the two
 * in lockstep. Every selector is scoped under .vu-rel-*, which only renders while the mod is on,
 * so the sheet staying in place when the mod is switched off has no effect.
 */
function installStyles(): void {
  const attr = `data-vxmod-style`
  document.head.querySelector(`style[${attr}="${MOD_ID}"]`)?.remove()
  const el = document.createElement('style')
  el.setAttribute(attr, MOD_ID)
  el.textContent = styles
  document.head.appendChild(el)
}

installStyles()

registerHooks(MOD_ID, {
  bunnyboardPage: {
    id: 'relationships',
    word: 'RELATIONS',
    Mark: RelationshipChartIcon,
    Page: RelationshipChartPage
  }
})
