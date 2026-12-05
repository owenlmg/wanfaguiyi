import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { CARDS_48 } from '../src/data/cards'
import { ENEMIES_44, ENEMY_TRAITS_20 } from '../src/data/enemies'
import { EVENT_BRANCHES_12, OPPORTUNITIES_75 } from '../src/data/opportunities'
import {
  V3_AUDIO_MAP,
  V3_CARD_ALIAS_TO_ID,
  V3_CARD_ART_MAP,
  V3_ENEMY_ART_MAP,
  V3_FX_MAP,
  V3_INTERFACE_MAP,
  V3_NAV_ICON_MAP,
  V3_OPPORTUNITY_ART_MAP,
  V3_PORTRAIT_PILGRIM,
  V3_RARITY_FRAME_MAP,
  V3_RARE_ELEMENT_ICON_MAP,
  V3_SCENE_MAP,
  V3_TRAIT_ART_MAP,
  getCardArtUrl,
  resolveCardId,
} from '../src/data/v3-assets'

function readPublic(relPath: string): Buffer {
  return readFileSync(new URL('../public' + relPath, import.meta.url))
}

test('Each opponent uses a distinct local V3 WebP illustration', () => {
  const hashes = new Set<string>()
  for (const enemy of ENEMIES_44) {
    assert.equal(enemy.artPath, `/art/enemies/${enemy.id}.webp`)
    assert.equal(V3_ENEMY_ART_MAP[enemy.id], enemy.artPath)
    const asset = readPublic(enemy.artPath)
    assert.equal(asset.toString('ascii', 8, 12), 'WEBP')
    hashes.add(createHash('sha256').update(asset).digest('hex'))
  }
  assert.equal(hashes.size, 44)
})

test('All 48 cards, 75 opportunities, 12 events, and 20 traits map to distinct local V3 WebP files', () => {
  const cardHashes = new Set<string>()
  for (const card of CARDS_48) {
    const p = V3_CARD_ART_MAP[card.id]
    assert.equal(p, `/v3/cards/${card.id}.webp`)
    assert.equal(card.artPath, p)
    const buf = readPublic(p)
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP')
    cardHashes.add(createHash('sha256').update(buf).digest('hex'))
  }
  assert.equal(cardHashes.size, 48)

  const oppHashes = new Set<string>()
  for (const opp of OPPORTUNITIES_75) {
    const p = V3_OPPORTUNITY_ART_MAP[opp.name]
    assert.ok(p, `Missing V3 opportunity art for ${opp.name}`)
    const buf = readPublic(p)
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP')
    oppHashes.add(createHash('sha256').update(buf).digest('hex'))
  }
  assert.equal(oppHashes.size, 75)

  for (const ev of EVENT_BRANCHES_12) {
    assert.ok(V3_OPPORTUNITY_ART_MAP[ev.name], `Missing V3 event art for ${ev.name}`)
  }

  const traitHashes = new Set<string>()
  for (const trait of ENEMY_TRAITS_20) {
    const p = V3_TRAIT_ART_MAP[trait.name]
    assert.ok(p, `Missing V3 trait art for ${trait.name}`)
    const buf = readPublic(p)
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP')
    traitHashes.add(createHash('sha256').update(buf).digest('hex'))
  }
  assert.equal(traitHashes.size, 20)
})

test('V3 frames, scenes, portrait, interface, FX spritesheets, and OGG audio exist without bloat files in public/', () => {
  assert.equal(V3_RARITY_FRAME_MAP.length, 7)
  for (const p of V3_RARITY_FRAME_MAP) assert.ok(readPublic(p).length > 0)

  assert.equal(Object.keys(V3_SCENE_MAP).length, 10)
  for (const p of Object.values(V3_SCENE_MAP)) {
    assert.equal(readPublic(p).toString('ascii', 8, 12), 'WEBP')
  }

  assert.equal(readPublic(V3_PORTRAIT_PILGRIM).toString('ascii', 8, 12), 'WEBP')

  for (const p of Object.values(V3_INTERFACE_MAP)) assert.ok(readPublic(p).length > 0)
  for (const nav of Object.values(V3_NAV_ICON_MAP)) {
    assert.ok(readPublic(nav.normal).length > 0)
    assert.ok(readPublic(nav.selected).length > 0)
  }
  for (const p of Object.values(V3_RARE_ELEMENT_ICON_MAP)) {
    assert.ok(p && readPublic(p).length > 0)
  }
  for (const fx of Object.values(V3_FX_MAP)) {
    assert.ok(readPublic(fx.path).length > 0)
  }
  for (const p of Object.values(V3_AUDIO_MAP)) {
    assert.equal(readPublic(p).toString('ascii', 0, 4), 'OggS')
  }

  // Ensure masters/, previous/, atlases/, preview.html are NOT in public/
  for (const forbidden of ['/v3/masters', '/v3/previous', '/v3/atlases', '/v3/preview.html', '/atlases', '/masters', '/previous']) {
    assert.equal(existsSync(new URL('../public' + forbidden, import.meta.url)), false, `Forbidden asset in public: ${forbidden}`)
  }
})

test('Explicit card ID and grade-name alias resolution maps all 48 cards consistently without index coupling', () => {
  for (const card of CARDS_48) {
    assert.equal(resolveCardId(card.id), card.id)
    assert.equal(resolveCardId(card.name), card.id, `Canonical name ${card.name} must resolve to ${card.id}`)
    assert.equal(getCardArtUrl(card.id), `/v3/cards/${card.id}.webp`)
    assert.equal(getCardArtUrl(card.name), `/v3/cards/${card.id}.webp`)
    for (const gName of card.gradeNames) {
      assert.equal(V3_CARD_ALIAS_TO_ID[gName], card.id, `Grade alias ${gName} must explicitly map to ${card.id}`)
      assert.equal(getCardArtUrl(gName), `/v3/cards/${card.id}.webp`)
    }
  }
  // Explicit spot checks from playtest report
  assert.equal(getCardArtUrl('铁剑'), '/v3/cards/card_06.webp')
  assert.equal(getCardArtUrl('剑'), '/v3/cards/card_06.webp')
  assert.equal(getCardArtUrl('剑心通明'), '/v3/cards/card_23.webp')
  assert.equal(getCardArtUrl('赤炎火种'), '/v3/cards/card_34.webp')
  assert.equal(getCardArtUrl('庚金剑气'), '/v3/cards/card_19.webp')
  assert.equal(getCardArtUrl('戊土灵石'), '/v3/cards/card_39.webp')
})
