import test from 'node:test'
import assert from 'node:assert/strict'
import { createNewPlayerSave, startCandidateBattle } from '../src/engine/progression'
import { executeStrike } from '../src/engine/combat'
import type { EvolutionTierKey, EvolutionOption, CardGradeIndex } from '../src/engine/types'

function sword(selected: Partial<Record<EvolutionTierKey,EvolutionOption>>, grade:CardGradeIndex=6){
 const save=createNewPlayerSave({slotId:1,name:'守恒测试',starterManualId:'card_01',seed:'audit-sword'})
 Object.assign(save.ownedCards.card_01,{level:50,grade,mastery:200,evolutions:selected})
 const battle=startCandidateBattle(save,save.enemyCandidates[0].candidateId)
 battle.enemy.hp=5000000
 battle.enemy.maxHp=5000000
 battle.enemy.baseReduction=.45
 battle.enemy.traits=[]
 return battle
}
test('card_01_1B: one additional hand card only while grade is unlocked',()=>{
 assert.equal(sword({xuan:'B'}).hand.length,sword({}).hand.length+1)
 assert.equal(sword({xuan:'B'},1).hand.length,sword({},1).hand.length)
})
test('card_01_3A: single-card strike penetrates fifteen percentage points only at unlocked grade',()=>{
 const pierce=(select:boolean,grade:CardGradeIndex)=>{
  const b=sword(select?{tian:'A'}:{},grade)
  return executeStrike(b,[b.hand[0].uid]).log.pierceTotal
 }
 assert.ok(Math.abs(pierce(true,4)-pierce(false,4)-.15)<1e-12)
 assert.equal(pierce(true,3),pierce(false,3))
})
test('card_01_4B: first strike is free and the next spends exactly one attack',()=>{
 const b=sword({sheng:'B'},5), base=sword({},5)
 const start=b.attacksLeft
 executeStrike(b,[b.hand[0].uid])
 executeStrike(base,[base.hand[0].uid])
 assert.equal(b.attacksLeft,start)
 assert.equal(base.attacksLeft,start-1)
 executeStrike(b,[b.hand[0].uid])
 assert.equal(b.attacksLeft,start-1)
})
