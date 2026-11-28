import { activeRulesFor, blessingIds, cardPity, isRewardItem, migratePlayer, syncUnifiedDeck } from './campaign'
import type { Player } from './campaign'
import { branchChoices, branchLevels, breakthroughs, catalog, daoArtById, gearSlots, resonances, TREASURE_SLOT } from './engine'
import { corruptionById, riskBoonById, tempBoonById } from './corruptions'
import { achievementRules, historyKinds } from './chronicle'
import { fiveElements, progression } from './world'

const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const fixed = (value: unknown) => typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value)
const decimal = (value: unknown) => typeof value === 'string' && /^\d+$/.test(value)
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const validId = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(catalog, id)
const validDaoArt = (id: unknown) => typeof id === 'string' && Object.hasOwn(daoArtById, id)
const numbers = (record: unknown) => object(record) && Object.values(record).every(integer)
const ids = (value: unknown): value is number[] => Array.isArray(value) && value.every(integer) && new Set(value).size === value.length
const ward = (value: unknown) => value === null || (object(value) &&
  integer(value.cut) && value.cut < 100 && typeof value.kind === 'string' &&
  (value.value === undefined || typeof value.value === 'string'))

const stanceKinds = new Set(['normal', 'fortify', 'expose', 'suppress-full', 'require-res'])
const rhythmValid = (value: unknown) => value === undefined || (Array.isArray(value) && value.every(phase =>
  object(phase) && integer(phase.attack) && typeof phase.kind === 'string' && stanceKinds.has(phase.kind) &&
  typeof phase.name === 'string' && typeof phase.text === 'string'
))

const achievementIds = new Set(achievementRules.map(rule => rule.id))
const branchIds = new Set(branchChoices.map(choice => choice.id))
const resIds = new Set(resonances.map(resonance => resonance.id))
const cultivationIds = new Set(breakthroughs.map(choice => choice.id))
const validBlessingIds = new Set(blessingIds)

export function encodeSave(player: Player) {
  return JSON.stringify({ format: 'wanfa-guiyi', player }, null, 2)
}

export function decodeSave(payload: unknown): Player {
  const value = object(payload) && payload.format === 'wanfa-guiyi' ? payload.player : payload
  const player = migratePlayer(value)
  if (!player || player.version !== 9 || !validDaoArt(player.daoArt) ||
    typeof player.seed !== 'string' || !player.seed ||
    ![player.frontier, player.realm, player.attempts, player.rng, player.nextUid, player.pity, player.defeats].every(integer) ||
    player.rng === 0 || player.rng > 0xffffffff || player.pity > cardPity.after ||
    ![player.cultivation, player.power, player.mult, player.peak].every(decimal) || typeof player.trialPassed !== 'boolean' ||
    (player.breakthrough !== null && !integer(player.breakthrough)) ||
    !integer(player.bonusRewardsRemaining ?? 0) ||
    !Array.isArray(player.forgottenIds) || !player.forgottenIds.every(validId) ||
    !Array.isArray(player.activeBoons) || !player.activeBoons.every(b =>
      object(b) && (b.kind === 'temp' ? Object.hasOwn(tempBoonById, String(b.id)) : b.kind === 'risk' && Object.hasOwn(riskBoonById, String(b.id))) &&
      integer(b.remaining)
    ) ||
    !numbers(player.items) || !['core', 'essence', 'dust'].every(key => integer(player.items[key])) ||
    !numbers(player.insights) || !numbers(player.training) || !numbers(player.manualMastery) ||
    !numbers(player.resonanceLevels) || Object.keys(player.resonanceLevels).some(id => !resIds.has(id)) ||
    !Array.isArray(player.legacyCultivation) || !player.legacyCultivation.every(id => cultivationIds.has(id)) ||
    !Array.isArray(player.achievements) || new Set(player.achievements).size !== player.achievements.length ||
    !player.achievements.every(id => achievementIds.has(id)) ||
    !Array.isArray(player.history) || !player.history.every(row => object(row) && integer(row.stage) &&
      historyKinds.includes(row.kind) && typeof row.title === 'string' &&
      (row.damage === undefined || decimal(row.damage)) && (row.detail === undefined || typeof row.detail === 'string')) ||
    (player.bestHit !== null && (!object(player.bestHit) || !decimal(player.bestHit.damage) || player.bestHit.damage !== player.peak ||
      !integer(player.bestHit.stage) || typeof player.bestHit.enemy !== 'string' ||
      !['frontier', 'training', 'trial'].includes(player.bestHit.mode) ||
      !Array.isArray(player.bestHit.gear) || !player.bestHit.gear.every(card => object(card) && validId(card.id) &&
        [card.level, card.stars, card.quality].every(integer)) ||
      !Array.isArray(player.bestHit.auxiliaries) || !player.bestHit.auxiliaries.every(validId))) ||
    !Array.isArray(player.discoveries) || !player.discoveries.every(validId) ||
    !Array.isArray(player.collection) || !player.collection.every(card => object(card) && validId(card.id) &&
      [card.uid, card.xp, card.level, card.stars, card.quality].every(integer) &&
      (card.investedXp === undefined || integer(card.investedXp)) &&
      (card.bound === undefined || typeof card.bound === 'boolean') &&
      card.uid < player.nextUid && card.stars <= progression.starCopies.length && card.quality < progression.quality.length &&
      (card.branches === undefined || (object(card.branches) && Object.entries(card.branches).every(([level, id]) =>
        branchLevels.includes(Number(level)) && Number(level) <= card.level + 1 && branchIds.has(id)))))) {
    throw new Error('存档缺少有效的角色数据')
  }

  if (!ids(player.collection.map(card => card.uid))) throw new Error('存档卡牌编号重复')
  const owned = new Map(player.collection.map(card => [card.uid, card]))
  if (!ids(player.deck) || player.deck.length < progression.deck.min ||
    !player.deck.every(uid => owned.has(uid) && catalog[owned.get(uid)!.id].slot === '辅助') ||
    !ids(player.gear) || player.gear.length !== gearSlots.length ||
    !player.gear.every((uid, slot) => owned.has(uid) && catalog[owned.get(uid)!.id].slot === gearSlots[slot]) ||
    (player.treasure !== null && (!integer(player.treasure) || !owned.has(player.treasure) || catalog[owned.get(player.treasure)!.id].slot !== TREASURE_SLOT || activeRulesFor(player, { ignoreBoons: true }).treasureSlots < 1))) {
    throw new Error('存档的牌库或装备不合法')
  }

  const validOpportunityKinds = new Set([
    'xp-random', 'level-pick', 'dupe-convert', 'forget', 'upgrade-tier', 'manual-enlighten',
    'xp-transfer', 'gear-forge', 'cultivation-pill', 'unlock-manual', 'unlock-treasure',
    'unlock-card', 'temp-boon', 'risk-boon', 'gear', 'aux', 'relic', 'material', 'advance',
    'resonance', 'blessing', 'purge', 'curse'
  ])
  const validOpportunity = (choice: unknown) => object(choice) &&
    typeof choice.kind === 'string' && validOpportunityKinds.has(choice.kind) &&
    typeof choice.id === 'string' && choice.id.length > 0 &&
    integer(choice.quality) && choice.quality < progression.quality.length &&
    integer(choice.amount) &&
    (choice.targetUid === undefined || integer(choice.targetUid))

  if (player.pending !== null && (!object(player.pending) || !integer(player.pending.stage) ||
    !Array.isArray(player.pending.choices) || player.pending.choices.length < 1 || player.pending.choices.length > 5 ||
    !player.pending.choices.every(validOpportunity))) {
    throw new Error('存档机缘不合法')
  }

  if (player.battle !== null) {
    const run = player.battle?.run
    const maxQi = run?.rules?.skillEnergyMax ?? 150
    const maxPlay = run?.rules?.maxPlayCards ?? 5
    const validCardStatuses = (statuses: unknown) => {
      if (statuses === undefined) return true
      if (!object(statuses)) return false
      return Object.values(statuses).every(st =>
        object(st) && typeof st.id === 'string' && Object.hasOwn(corruptionById, st.id) &&
        integer(st.stacks) && integer(st.appliedAtAttack)
      )
    }
    if (!run || !run.expedition || !['battle', 'lost', 'reward'].includes(run.phase) ||
      !['frontier', 'training', 'trial'].includes(player.battle.mode) || !ids(player.battle.participants) ||
      ![run.stage, run.attacks, run.redraws, run.rng, run.shuffles].every(integer) ||
      run.rng === 0 || run.rng > 0xffffffff ||
      (run.qi !== undefined && (!integer(run.qi) || run.qi > maxQi)) ||
      (run.daoArt !== undefined && !validDaoArt(run.daoArt)) ||
      (run.daoArtArmed !== undefined && typeof run.daoArtArmed !== 'boolean') ||
      (run.continued !== undefined && typeof run.continued !== 'boolean') ||
      ![run.damage, run.permanentP, run.peakDamage, run.expedition.bonusM, run.expedition.enemy?.target].every(decimal) ||
      BigInt(run.expedition.enemy.target) === 0n || !Array.isArray(run.expedition.enemy.affixes) ||
      !rhythmValid(run.expedition.enemy.rhythm) ||
      ![run.expedition.attacks, run.expedition.redraws, run.expedition.handSize].every(integer) ||
      run.expedition.handSize > 7 || typeof run.expedition.enemy.name !== 'string' || !/^\d+$/.test(run.expedition.enemy.art) ||
      (run.expedition.enemy.element !== undefined && !fiveElements.includes(run.expedition.enemy.element)) ||
      !ward(run.expedition.enemy.ward) || !run.expedition.enemy.affixes.every(affix => object(affix) &&
        typeof affix.name === 'string' && (affix.ward === undefined || ward(affix.ward))) ||
      (run.last !== null && (!run.last || !decimal(run.last.damage) || !decimal(run.last.p) ||
        !fixed(run.last.m) || !fixed(run.last.r) || !Array.isArray(run.last.steps) ||
        !run.last.steps.every(step => typeof step === 'string') || !Array.isArray(run.last.resonances))) ||
      !Array.isArray(run.deck) || !run.deck.every(copy => object(copy) && validId(copy.id) && integer(copy.uid) && integer(copy.level)) ||
      !Array.isArray(run.gear) || run.gear.length !== gearSlots.length || !run.gear.every(validId) ||
      (run.treasure !== undefined && run.treasure !== null && !validId(run.treasure)) ||
      (run.branchEffects !== undefined && (!object(run.branchEffects) ||
        !Object.values(run.branchEffects).every(values => Array.isArray(values) && values.every(id => branchIds.has(id))))) ||
      (player.battle.insights !== undefined && (!object(player.battle.insights) ||
        !Object.entries(player.battle.insights).every(([id, value]) => validId(id) && decimal(value)))) ||
      !numbers(run.gearLevels) || !numbers(run.resonanceLevels) ||
      !Array.isArray(run.cultivation) || !run.cultivation.every(id => cultivationIds.has(id)) ||
      ![run.hand, run.draw, run.discard, run.selected].every(ids) || run.selected.length > maxPlay || run.hand.length > 7 ||
      (run.banished !== undefined && !ids(run.banished)) ||
      !validCardStatuses(run.cardStatuses) ||
      (run.activeBacklashes !== undefined && (!Array.isArray(run.activeBacklashes) || !run.activeBacklashes.every(bl =>
        object(bl) && typeof bl.id === 'string' && typeof bl.sourceId === 'string' && typeof bl.sourceName === 'string' &&
        ['damageFactor', 'maxPlayMod', 'handSizeMod'].includes(String(bl.kind)) &&
        typeof bl.value === 'number' && Number.isFinite(bl.value) && typeof bl.remaining === 'number' && Number.isInteger(bl.remaining)
      ))) ||
      (run.curseStacks !== undefined && !numbers(run.curseStacks)) ||
      !run.selected.every(uid => run.hand.includes(uid)) ||
      !ids([...run.hand, ...run.draw, ...run.discard, ...(run.banished ?? [])]) ||
      [...run.hand, ...run.draw, ...run.discard, ...(run.banished ?? [])].length !== run.deck.length ||
      !run.deck.every(copy => [...run.hand, ...run.draw, ...run.discard, ...(run.banished ?? [])].includes(copy.uid))) {
      throw new Error('存档战斗快照不合法')
    }
  }
  syncUnifiedDeck(player)
  return player
}
