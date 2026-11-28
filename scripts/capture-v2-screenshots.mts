import { mkdirSync, writeFileSync } from 'node:fs'
import { awardCard, beginBattle, createPlayer, equipCard } from '../src/campaign'
import { TREASURE_SLOT_INDEX } from '../src/engine'

const OUT_JSON = '/tmp/v2-ui-fixtures.json'

function makeBattleState(name: string, setup: (p: ReturnType<typeof createPlayer>) => void) {
  const player = createPlayer('v2-ui-' + name)
  setup(player)
  if (!beginBattle(player)) throw new Error('beginBattle failed for ' + name)
  return player
}

function makeCampState(name: string, setup: (p: ReturnType<typeof createPlayer>) => void) {
  const player = createPlayer('v2-ui-' + name)
  setup(player)
  return player
}

const fixtures = {
  hand3: makeBattleState('3hand', p => {
    const m = awardCard(p, 'jimie-mojing', 2, 3)
    equipCard(p, 0, m.uid)
  }),
  hand5: makeBattleState('5hand', p => {
    p.manualMastery['breath'] = 15
  }),
  hand7: makeBattleState('7hand', p => {
    const m = awardCard(p, 'wanfa-guizong', 3, 4)
    equipCard(p, 0, m.uid)
  }),
  slot4: makeBattleState('4slot', p => {
    const m = awardCard(p, 'yubao-zhenjing', 2, 3)
    equipCard(p, 0, m.uid)
    const t = awardCard(p, 'seal', 2, 2)
    equipCard(p, TREASURE_SLOT_INDEX, t.uid)
  }),
  noskill: makeBattleState('noskill', p => {
    const m = awardCard(p, 'tianmo-jieti', 3, 2)
    equipCard(p, 0, m.uid)
  }),
  camp: makeCampState('camp', p => {
    p.frontier = 14
    p.realm = 1
    p.manualMastery['breath'] = 18
    awardCard(p, 'wanfa-guizong', 3, 2)
    awardCard(p, 'yubao-zhenjing', 2, 1)
    awardCard(p, 'jimie-mojing', 2, 1)
    awardCard(p, 'seal', 2, 1)
  })
}

mkdirSync('/tmp', { recursive: true })
writeFileSync(OUT_JSON, JSON.stringify(fixtures))
console.log('Wrote fixtures to', OUT_JSON)
