import { registerHooks } from '@vx/modkit/renderer'
import { RelationshipChartPage } from './RelationshipChartPage'
import { RelationshipChartIcon } from './RelationshipChartIcon'

export const MOD_ID = 'relationship-chart'

registerHooks(MOD_ID, {
  bunnyboardPage: {
    id: 'relationships',
    word: 'RELATIONS',
    Mark: RelationshipChartIcon,
    Page: RelationshipChartPage
  }
})
