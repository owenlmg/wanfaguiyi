import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { HIDDEN_EVENTS_8, TITLES_CATALOG } from '../src/data/achievements'
import { CARDS_48, CARD_BY_ID, INHERITANCE_CHALLENGES } from '../src/data/cards'
import {
  BREAKTHROUGH_TRIAL_IDS,
  ENEMIES_44,
  ENEMY_BY_ID,
  ENEMY_TRAITS_20,
  REALM_BASE_HP,
  REALM_COEFFICIENTS,
  REINCARNATION_STAGES,
  TRIBULATION_STAGES,
} from '../src/data/enemies'
import { BASE_EFFECTS_48, EVOLUTIONS_720, EVOLUTIONS_BY_CARD } from '../src/data/evolutions'
import { EVENT_BRANCHES_12, OPPORTUNITIES_75 } from '../src/data/opportunities'

const PUBLIC_DIR = path.resolve(process.cwd(), 'public')

test('D01: Complete V4 content counts (48 cards, 720 evolutions, 44 enemies, 20 traits, 75 opportunities, 12 events)', () => {
  assert.equal(CARDS_48.length, 48, 'Must have exactly 48 cards')
  assert.equal(CARDS_48.filter(c => c.category === 'manual').length, 5)
  assert.equal(CARDS_48.filter(c => c.category === 'equipment').length, 5)
  assert.equal(CARDS_48.filter(c => c.category === 'move').length, 3)
  assert.equal(CARDS_48.filter(c => c.category === 'treasure').length, 5)
  assert.equal(CARDS_48.filter(c => c.category === 'auxiliary').length, 30)

  assert.equal(BASE_EFFECTS_48.length, 48)
  assert.equal(EVOLUTIONS_720.length, 720)
  for (const card of CARDS_48) {
    assert.equal(
      EVOLUTIONS_BY_CARD[card.id]?.length,
      15,
      `Card ${card.id} (${card.name}) must have exactly 15 evolution options (5 grades x 3)`,
    )
    assert.equal(card.gradeNames.length, 7, `Card ${card.id} must have 7 grade names`)
  }
  assert.equal(
    EVOLUTIONS_720.filter(e => e.status === 'MAPPED').length,
    720,
    'All 720 evolutions must be MAPPED in effect-manifest.json',
  )

  assert.equal(ENEMIES_44.length, 44, 'Must have exactly 44 enemy templates')
  assert.equal(ENEMY_TRAITS_20.length, 20, 'Must have exactly 20 enemy traits')
  assert.equal(REALM_COEFFICIENTS.length, 9)
  assert.equal(REALM_BASE_HP.length, 9)
  assert.equal(BREAKTHROUGH_TRIAL_IDS.length, 9)
  assert.equal(TRIBULATION_STAGES.length, 3)
  assert.equal(REINCARNATION_STAGES.length, 3)
  assert.equal(OPPORTUNITIES_75.length, 75, 'Must have exactly 75 opportunities')
  assert.equal(EVENT_BRANCHES_12.length, 12, 'Must have exactly 12 event branches')
  assert.equal(INHERITANCE_CHALLENGES.length, 15, 'Must have 15 fixed inheritance challenges')
  assert.ok(TITLES_CATALOG.length >= 14)
  assert.equal(HIDDEN_EVENTS_8.length, 8)
})

test('D02: All 48 card art files, 44 enemy art files, and 4 bespoke scene backdrops exist on disk', () => {
  for (const c of CARDS_48) {
    assert.ok(c.artPath.startsWith('/'), `Card ${c.id} artPath must be rooted`)
    const full = path.join(PUBLIC_DIR, c.artPath)
    assert.ok(existsSync(full), `Missing card art file: ${full}`)
  }
  for (const e of ENEMIES_44) {
    const full = path.join(PUBLIC_DIR, e.artPath)
    assert.ok(existsSync(full), `Missing enemy art file: ${full}`)
  }
  for (const bg of [
    '/assets/home-bg.jpg',
    '/assets/cultivator-meditate.jpg',
    '/assets/reincarnation-bg.jpg',
    '/assets/endless-bg.jpg',
  ]) {
    assert.ok(existsSync(path.join(PUBLIC_DIR, bg)), `Missing scene art file: ${bg}`)
  }
})

test('D03: Cross-reference integrity between trials, inheritance challenges, and cards/enemies', () => {
  for (const tid of BREAKTHROUGH_TRIAL_IDS) {
    assert.ok(ENEMY_BY_ID[tid], `Breakthrough trial ${tid} must exist in ENEMY_BY_ID`)
  }
  for (const ch of INHERITANCE_CHALLENGES) {
    assert.ok(CARD_BY_ID[ch.cardId], `Inheritance card ${ch.cardId} must exist`)
    assert.ok(ENEMY_BY_ID[ch.enemyTemplateId], `Inheritance enemy ${ch.enemyTemplateId} must exist`)
  }
  for (const ev of EVENT_BRANCHES_12) {
    assert.equal(ev.choices.length, 2, `Event ${ev.name} must have 2 choices`)
  }
})
