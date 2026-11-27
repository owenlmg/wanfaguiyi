import test from 'node:test'
import assert from 'node:assert/strict'
import { awardCard, beginBattle, breakRealm, canConfigure, cardByUid, createPlayer, cultivateCard, editDeck, equipCard, migratePlayer, previewPlayer, raiseStar, strikePlayer, takeOpportunity } from '../src/campaign'
import { newRun } from '../src/engine'
import { encounterFor } from '../src/world'

test('world is seed-stable, has a boss every 20 stages, and extends beyond ascension', () => {
  for (const stage of [0,19,179,180,199,200,20000,1000000000000]) {
    const enemy = encounterFor('world',stage)
    assert.deepEqual(enemy,encounterFor('world',stage))
    assert.equal(enemy.boss,(stage+1)%20===0)
    assert(BigInt(enemy.target)>0n)
  }
  assert.match(encounterFor('world',180).realm,/仙界/)
})
test('first clear generates one persistent weighted set of three, with guaranteed boss quality', () => {
  const player=createPlayer('loot')
  player.frontier=19
  assert(beginBattle(player))
  const run=player.battle!.run
  run.damage=run.expedition!.enemy.target
  strikePlayer(player)
  assert.equal(player.frontier,20)
  assert.equal(player.pending!.choices.length,3)
  assert(player.pending!.choices.some(reward=>reward.quality>=2))
  const same=migratePlayer(JSON.parse(JSON.stringify(player)))!
  assert.deepEqual(same.pending,player.pending)
  assert(!beginBattle(same))
  assert(takeOpportunity(same,0))
  assert(!takeOpportunity(same,0))
})
test('failure preserves collection and retries; loadout changes require peace and legal cards', () => {
  const player=createPlayer('retry')
  const newSword=awardCard(player,'river-sword')
  const newAux=awardCard(player,'edge')
  assert(equipCard(player,2,newSword.uid))
  assert(editDeck(player,newAux.uid))
  const cards=structuredClone(player.collection)
  beginBattle(player)
  assert(!canConfigure(player))
  assert(!editDeck(player,newAux.uid))
  const run=player.battle!.run
  run.expedition!.enemy.target='1000000000'
  for(let i=0;i<4;i++) strikePlayer(player)
  assert.equal(run.phase,'lost')
  assert.deepEqual(player.collection,cards)
  assert(beginBattle(player))
  assert.equal(player.battle!.run.stage,0)
})
test('legacy migration preserves physical hand, random state and upgrades', () => {
  const old=newRun('legacy-v2')
  old.stage=3
  old.damage='235'
  old.gearLevels.sword=2
  old.selected=[old.hand[0]]
  const converted=migratePlayer(old)!
  assert.equal(converted.frontier,3)
  const run=converted.battle!.run
  assert.equal(run.rng,old.rng)
  assert.equal(run.damage,'235')
  assert.deepEqual(run.hand.map(uid=>run.deck.find(card=>card.uid===uid)!.id), old.hand.map(uid=>old.deck.find(card=>card.uid===uid)!.id))
  assert.equal(converted.collection.find(card=>card.id==='sword')!.level,2)
})

test('progression preserves experience, limits training yield and allows four-star growth from unused copies', () => {
  const player=createPlayer('growth-v3')
  const weapon=player.gear[2]
  const card=cardByUid(player,weapon)!
  player.items.dust=2
  assert(cultivateCard(player,weapon,2))
  assert(card.level>0)
  const old=card.level
  player.realm=1
  player.items.essence=1
  awardCard(player,card.id)
  assert(raiseStar(player,weapon))
  assert.equal(card.stars,1)
  assert.equal(card.level,old)
  player.frontier=1
  for(let i=0;i<4;i++){
    assert(beginBattle(player,0))
    const run=player.battle!.run
    run.damage=run.expedition!.enemy.target
    strikePlayer(player)
    assert.equal(player.pending,null)
  }
  assert.equal(player.training[0],3)
  assert.equal(player.items.dust,3)
})
test('boss unlocks explicit breakthroughs and crossing into the immortal realm preserves assets', () => {
  const player=createPlayer('ascend')
  player.frontier=179
  player.realm=8
  beginBattle(player)
  const run=player.battle!.run
  run.damage=run.expedition!.enemy.target
  strikePlayer(player)
  assert.equal(player.realm,8)
  assert.equal(player.breakthrough,9)
  assert(!breakRealm(player))
  takeOpportunity(player,0)
  const previouslyOwned=player.collection.map(card=>card.uid)
  assert(breakRealm(player))
  assert.equal(player.realm,9)
  assert.deepEqual(player.collection.map(card=>card.uid),previouslyOwned)
  assert(beginBattle(player))
  assert.equal(player.battle!.run.hand.length,7)
})

test('enemy affixes and special equipment rules affect scoring without consuming RNG', () => {
  const player=createPlayer('affix')
  player.frontier=119
  player.realm=5
  const manual=awardCard(player,'cloud-script')
  const axe=awardCard(player,'star-axe')
  assert(equipCard(player,0,manual.uid))
  assert(equipCard(player,2,axe.uid))
  beginBattle(player)
  const run=player.battle!.run
  assert(run.expedition!.enemy.affixes.length)
  assert.deepEqual(run.expedition!.enemy,encounterFor(player.seed,119))
  const rng=run.rng
  const result=previewPlayer(player)!
  assert(result.matches!.some(match=>match.id==='gear-sky-cloud'))
  assert(result.steps.some(step=>step.includes('巡星钺') && step.includes('追加伤害')))
  assert.equal(run.rng,rng)
})
