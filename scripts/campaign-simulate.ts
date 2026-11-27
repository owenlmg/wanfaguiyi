import { writeFileSync } from 'node:fs'
import { beginBattle, breakRealm, createPlayer, cultivateCard, editDeck, equipCard, raiseStar, starPlan, strikePlayer, takeOpportunity, trainingRemaining } from '../src/campaign'
import type { Player } from '../src/campaign'
import { calculate, catalog, gearSlots, paths, redraw } from '../src/engine'
import { chapterFor, encounterFor, realmName } from '../src/world'
import { combinations } from './simulate'

function best(player: Player, aggressive: boolean) {
  const run=player.battle!.run
  let value = -1n
  let damage = 0n
  let selected: number[] = []
  for (const combo of combinations(run.hand)) {
    run.selected = combo
    const result = calculate(run,false)
    const hit = BigInt(result.damage)
    const score = aggressive ? hit : hit + BigInt(result.drawBonus ?? 0) * 6n + BigInt(result.growth ?? 0) * BigInt(run.attacks)
    if (score > value) { value = score; selected = combo; damage = hit }
  }
  run.selected = selected
  return damage
}
function fight(player: Player, stage: number, aggressive: boolean) {
  if (!beginBattle(player,stage)) throw new Error('Invalid simulation battle')
  const run=player.battle!.run
  while(run.phase==='battle'){
    const bestDamage=best(player,aggressive)
    const remaining=BigInt(run.expedition!.enemy.target)-BigInt(run.damage)
    if(run.redraws && bestDamage*BigInt(run.attacks)<remaining*11n/10n){
      const keep=run.selected
      const rejects=run.hand.filter(uid=>!keep.includes(uid)).slice(0,3)
      run.selected=rejects.length ? rejects : run.hand.slice(0,1)
      redraw(run)
      best(player,aggressive)
    }
    strikePlayer(player,false)
  }
  return run
}
function camp(player: Player, affinity: string) {
  const available=player.pending?.choices
  if(available){
    const weights = { blessing: 29, material: 19, gear: 16, relic: 15, aux: 13, resonance: 12, advance: 6 }
    const pick=available.map((item,index)=>({item,index,weight:weights[item.kind]+item.quality*3+
      (catalog[item.id]?.tags.includes(affinity)?8:0)})).sort((a,b)=>b.weight-a.weight)[0]
    const previous=player.nextUid
    takeOpportunity(player,pick.index)
    if(player.nextUid>previous){
      const card=player.collection[player.collection.length-1]
      const options=player.gear.map((uid,index)=>({card:player.collection.find(item=>item.uid===uid)!, index}))
        .filter(item=>gearSlots[item.index]===catalog[card.id].slot)
      if(options.length){
        const weakest=options.sort((a,b)=>a.card.level-b.card.level)[0]
        const newAffinity=catalog[card.id].tags.includes(affinity)
        const oldAffinity=catalog[weakest.card.id].tags.includes(affinity)
        if(card.level+card.quality+Number(newAffinity)*3>=weakest.card.level+Number(oldAffinity)*3) equipCard(player,weakest.index,card.uid)
      } else if(catalog[card.id].slot==='辅助' && (catalog[card.id].tags.includes(affinity)||card.quality>=2)){
        if(player.deck.length>=12){
          const weakest=player.collection.filter(item=>player.deck.includes(item.uid)).sort((a,b)=>
            a.level+Number(catalog[a.id].tags.includes(affinity))*3-b.level-Number(catalog[b.id].tags.includes(affinity))*3)[0]
          if(weakest.level<=card.quality+2) editDeck(player,weakest.uid)
        }
        if(player.deck.length<12) editDeck(player,card.uid)
      }
    }
  }
  if(player.breakthrough!==null && !breakRealm(player)) throw new Error('Unresolvable breakthrough')
  if(player.items.dust>=2){
    const slot=player.items.dust%2===0 ? 0 : 2
    cultivateCard(player,player.gear[slot],Math.min(4,player.items.dust))
  }
  for(const uid of [...player.gear,...player.deck]){
    if(starPlan(player,uid).enabled) raiseStar(player,uid)
  }
}
export function simulateCampaign(samples: number, limit: number) {
  const realms = Array.from({length:Math.ceil(limit/20)},(_,index)=>({realm:realmName(index), entered:0, clears:0, attempts:0, wins:0, damage:0n, target:0n}))
  const runs = []
  for(let i=0;i<samples;i++){
    const seed='immortal-'+Math.imul(i+1,0x9e3779b1).toString(36)
    const path=i%7===0 ? undefined : paths[i%7-1]
    const player=createPlayer(seed,path?.id)
    let retries=0
    let training=0
    let consecutive=0
    while(player.frontier<limit && consecutive<7){
      const stage=player.frontier, index=chapterFor(stage), stats=realms[index]
      if(stage%20===0 && consecutive===0) stats.entered++
      const run=fight(player,stage,i%2===0)
      stats.attempts++
      stats.damage+=BigInt(run.damage)
      stats.target+=BigInt(run.expedition!.enemy.target)
      if(player.frontier>stage){
        stats.wins++
        if((stage+1)%20===0) stats.clears++
        consecutive=0
        camp(player,path?.tag??'')
      }else{
        retries++
        consecutive++
        const available = Array.from({length:Math.min(stage,10)},(_,index)=>stage-index-1).find(stage=>trainingRemaining(player,stage)>0)
        if(available!==undefined){
          fight(player,available,true)
          training++
          camp(player,path?.tag??'')
        }
      }
    }
    runs.push({seed,path:path?.name??'通用',frontier:player.frontier,playerRealm:player.realm,retries,training,peak:player.peak,
      collection:player.collection.length,stars:player.collection.reduce((sum,card)=>sum+card.stars,0),
      gearLevel:Math.round(player.gear.reduce((sum,uid)=>sum+player.collection.find(card=>card.uid===uid)!.level,0)*10/6)/10})
  }
  return {samples,limit,reachedLimit:runs.filter(run=>run.frontier===limit).length,ascended:runs.filter(run=>run.playerRealm>=9).length,
    retries:runs.reduce((sum,run)=>sum+run.retries,0),training:runs.reduce((sum,run)=>sum+run.training,0),
    peak:runs.reduce((best,run)=>BigInt(run.peak)>BigInt(best)?run.peak:best,'0'),
    realms:realms.map(({damage,target,...realm},index)=>({...realm, sampleBossTarget: encounterFor('reference',(index+1)*20-1).target,
      meanDamage:realm.attempts?String(damage/BigInt(realm.attempts)):'0',meanTarget:realm.attempts?String(target/BigInt(realm.attempts)):'0'})),
    runs}
}

if(process.argv[1]?.endsWith('campaign-simulate.ts')){
  const samples=Number(process.argv[2]??56), limit=Number(process.argv[3]??220)
  if(![samples,limit].every(value=>Number.isSafeInteger(value)&&value>0)) throw new Error('样本和关卡上限需为正整数')
  const result=simulateCampaign(samples,limit)
  if(process.argv[4]) writeFileSync(process.argv[4],JSON.stringify(result,null,2)+'\n')
  const {runs,...summary}=result
  console.log(JSON.stringify(summary,null,2))
}
