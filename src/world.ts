import templates from './enemies.json'
import realms from './realms.json'
import progression from './progression.json'
import rawAffixes from './enemy-affixes.json'
import enemyNames from './enemy-names.json'
import { buildEnemyCorruptionConfig } from './corruptions'
import type { Affix, Encounter, EncounterPhase, EnemyRank, FiveElement, StanceKind, Ward } from './types'

export type { Affix, Encounter, EncounterPhase, EnemyRank, FiveElement, StanceKind, Ward }
const affixes = rawAffixes as Affix[]
export { progression, realms }

export const fiveElements: readonly FiveElement[] = ['金', '木', '水', '火', '土']

// 传统五行相克：水克火、火克金、金克木、木克土、土克水
const counteredByMap: Record<FiveElement, FiveElement> = {
  金: '火',
  木: '金',
  水: '土',
  火: '水',
  土: '木'
}

// 传统五行相生（上游生出当前属性）：土生金、水生木、金生水、木生火、火生土
const generatedByMap: Record<FiveElement, FiveElement> = {
  金: '土',
  木: '水',
  水: '金',
  火: '木',
  土: '火'
}

// 当前属性克制的目标
const countersMap: Record<FiveElement, FiveElement> = {
  金: '木',
  木: '土',
  土: '水',
  水: '火',
  火: '金'
}

export function elementCountering(enemyElement: FiveElement): FiveElement {
  return counteredByMap[enemyElement]
}

export function elementResistedBy(enemyElement: FiveElement): FiveElement {
  return countersMap[enemyElement]
}

export function elementGenerating(element: FiveElement): FiveElement {
  return generatedByMap[element]
}

export type ElementMatchup = 'counter' | 'assist' | 'resisted' | 'thunder' | 'wind' | 'xuan'

export function elementMatchup(cardElement: string, enemyElement?: FiveElement): ElementMatchup | undefined {
  if (!enemyElement) return undefined
  if (cardElement === '雷') return 'thunder'
  if (cardElement === '风') return 'wind'
  if (cardElement === '玄') return 'xuan'
  const counter = elementCountering(enemyElement)
  if (cardElement === counter) return 'counter'
  if (cardElement === elementGenerating(counter)) return 'assist'
  if (cardElement === elementResistedBy(enemyElement)) return 'resisted'
  return undefined
}

const templateElementPools: Record<string, FiveElement[]> = {
  puppet: ['金'],
  fox: ['火'],
  mandrill: ['土'],
  dragon: ['水'],
  snake: ['木', '水'],
  musician: ['木', '金'],
  corpse: ['火', '金', '土'],
  lord: ['金', '木', '水', '火', '土'],
  'snow-beast': ['水'],
  'thunder-guard': ['金', '火'],
  'five-warden': ['金', '木', '水', '火', '土']
}

function enemyElementFor(seed: string, stage: number, templateId: string): FiveElement {
  const pool = templateElementPools[templateId] ?? fiveElements
  if (pool.length === 1) return pool[0]
  const random = { rng: seedHash(seed + '|element|' + stage) }
  return pool[stepRng(random, pool.length)]
}

export function seedHash(seed: string) {
  let hash = 2166136261
  for (const char of seed) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619)
  return (hash >>> 0) || 1
}

export function stepRng(source: { rng: number }, max: number) {
  let x = source.rng
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  source.rng = x >>> 0
  return max > 0 ? Math.floor(source.rng * max / 4294967296) : 0
}

export function chapterFor(stage: number) {
  return Math.floor(stage / progression.stagesPerRealm)
}

export function realmFor(chapter: number) {
  return realms[Math.min(chapter, realms.length - 1)]
}

export function realmName(chapter: number) {
  return realmFor(chapter).name + (chapter >= realms.length ? '·' + (chapter - realms.length + 2) + '重天' : '')
}

export function realmPower(chapter: number) {
  return realmFor(chapter).power + Math.max(0, chapter - (realms.length - 1)) * progression.endlessPowerPerCycle
}

export function describeWard(ward: Ward): string {
  switch (ward.kind) {
    case 'always': return `常驻减伤 ${ward.cut}%（破障可抵消）`
    case 'missing': return `未选${ward.value}系辅助时减伤 ${ward.cut}%`
    case 'noResonance': return `未触发辅助共鸣时减伤 ${ward.cut}%`
    case 'gearNoResonance': return `未触发装备共鸣时减伤 ${ward.cut}%`
    case 'full': return `选满 3 张辅助时减伤 ${ward.cut}%`
    case 'solo': return `仅选 1 张辅助时减伤 ${ward.cut}%`
    case 'noWeapon': return `未装备${ward.value}类武器时减伤 ${ward.cut}%`
  }
}

const phaseDefinitions: Record<StanceKind, { name: string; text: string }> = {
  normal: { name: '常势', text: '按常规护体结算' },
  fortify: { name: '凝盾', text: '本招额外附加 15% 护体减伤（可被破障抵消）' },
  expose: { name: '破绽', text: '本招护体失效，且最终伤害追加 +25%' },
  'suppress-full': { name: '拒众势', text: '本招选满 3 张辅助时额外减伤 12%' },
  'require-res': { name: '合律势', text: '本招未触发辅助共鸣时额外减伤 12%' }
}

const rhythmTemplates: StanceKind[][] = [
  ['normal', 'fortify', 'expose', 'normal'],
  ['suppress-full', 'expose', 'fortify', 'expose'],
  ['fortify', 'require-res', 'expose', 'expose']
]

function buildRhythm(seed: string, stage: number): EncounterPhase[] {
  const random = { rng: seedHash(seed + '|rhythm|' + stage) }
  const pattern = rhythmTemplates[stepRng(random, rhythmTemplates.length)]
  return pattern.map((kind, index) => ({
    attack: index + 1,
    kind,
    ...phaseDefinitions[kind]
  }))
}

function realmHealth(chapter: number) {
  const { realmStarts, endlessStep, endlessAcceleration } = progression.target
  const last = realmStarts.length - 1
  if (chapter <= last) return BigInt(realmStarts[chapter])
  const additional = BigInt(chapter - last)
  return BigInt(realmStarts[last]) + additional * BigInt(endlessStep) + additional * (additional - 1n) * BigInt(endlessAcceleration) / 2n
}

export function isBreakthroughStage(stage: number) {
  return (stage + 1) % progression.stagesPerRealm === 0
}

function stageHealth(stage: number) {
  const chapter = chapterFor(stage)
  const stages = BigInt(progression.stagesPerRealm)
  const rankSize = BigInt(progression.stagesPerRank)
  const offset = BigInt(stage % progression.stagesPerRealm)
  const start = realmHealth(chapter)
  const span = realmHealth(chapter + 1) - start
  const sample = (position: bigint) => start + span * position * (position + stages) / (2n * stages * stages)
  const rankStart = offset / rankSize * rankSize
  const rankFloor = sample(rankStart)
  const rankSpan = sample(rankStart + rankSize) - rankFloor
  const slot = offset % rankSize
  const progress = slot === rankSize - 1n
    ? BigInt(progression.target.bossProgressPercent)
    : slot * 50n / (rankSize - 2n)
  return rankFloor + rankSpan * progress / 100n
}

function shuffleDeterministic<T>(items: readonly T[], seed: string): T[] {
  const result = [...items]
  const random = { rng: seedHash(seed) }
  for (let i = result.length - 1; i > 0; i--) {
    const j = stepRng(random, i + 1)
    const tmp = result[i]
    result[i] = result[j]
    result[j] = tmp
  }
  return result
}

function enemyDisplayName(
  seed: string,
  stage: number,
  chapter: number,
  rank: number,
  template: typeof templates[number],
  boss: boolean
): string {
  if (stage === 0) return template.name
  const offset = stage % progression.stagesPerRealm
  if (template.rank) {
    const prefixes = shuffleDeterministic(enemyNames.variantPrefixes, seed + '|vprefix|' + chapter)
    return prefixes[offset % prefixes.length] + '·' + template.name
  }
  const endlessSuffix = chapter >= realms.length
    ? '·' + enemyNames.endlessTitles[(chapter - realms.length) % enemyNames.endlessTitles.length]
    : ''
  if (boss) {
    const pool = (enemyNames.boss as Record<string, string[] | undefined>)[template.id]
    if (pool?.length) {
      const order = shuffleDeterministic(pool, seed + '|bname|' + chapter + '|' + template.id)
      const base = order[rank % order.length]
      return endlessSuffix ? base + endlessSuffix : base
    }
  }
  const rawPool = (enemyNames.normal as Record<string, string[] | undefined>)[template.id]
  const pool = chapter === 0 && template.id === 'puppet' ? rawPool?.filter(name => name !== template.name) : rawPool
  if (pool?.length) {
    const order = shuffleDeterministic(pool, seed + '|nname|' + chapter + '|' + template.id)
    const base = order[offset % order.length]
    if (offset >= order.length) {
      const prefixes = shuffleDeterministic(enemyNames.variantPrefixes, seed + '|nprefix|' + chapter)
      return prefixes[offset % prefixes.length] + '·' + base
    }
    return endlessSuffix ? base + endlessSuffix : base
  }
  return template.name
}

export function encounterFor(seed: string, stage: number): Encounter {
  const chapter = chapterFor(stage)
  const rank = Math.floor(stage % progression.stagesPerRealm / progression.stagesPerRank)
  const boss = (stage + 1) % progression.stagesPerRank === 0
  const random = { rng: seedHash(seed + '|enemy|' + stage) }
  const available = templates.filter(template => template.minRealm <= chapter && !template.rank && (!boss || template.bossTemplate))
  const variants = templates.filter(template => template.minRealm <= chapter && template.rank)
  const variant = !boss && stage >= progression.enemyVariants.firstStage && stepRng(random, 100) < progression.enemyVariants.chance
  const template = stage === 0 ? templates[0] : stepTemplate(variant && variants.length ? variants : available, random)
  const extra = affixes.filter(affix => affix.minRealm <= chapter)
  const selected: Affix[] = []
  const count = Math.min(extra.length, boss ? 2 : chapter >= 3 ? 1 + stepRng(random, 2) : chapter >= 1 || stage >= 5 && stepRng(random, 4) === 0 ? 1 : 0)
  for (let i = 0; i < count; i++) selected.push(extra.splice(stepRng(random, extra.length), 1)[0])
  const floor = stageHealth(stage)
  const ceiling = floor + (stageHealth(stage + 1) - floor - 1n) / 2n
  // Template and affix bonuses can use spare HP within this stage's band.
  let adjusted = floor * BigInt(template.factor) / 100n
  for (const affix of selected) adjusted = adjusted * BigInt(affix.factor) / 100n
  const target = adjusted > ceiling ? ceiling : adjusted
  const enemyRank = template.rank as EnemyRank | undefined
  const rhythm = boss || enemyRank ? buildRhythm(seed, stage) : undefined
  const name = enemyDisplayName(seed, stage, chapter, rank, template, boss)
  const element = enemyElementFor(seed, stage, template.id)
  const corruption = buildEnemyCorruptionConfig({
    template: template.id,
    element,
    boss,
    rank: enemyRank
  })
  return {
    stage,
    rank: enemyRank,
    template: template.id,
    type: template.type,
    name,
    element,
    realm: realmName(chapter) + progression.ranks[rank],
    target: String(target),
    art: template.art,
    title: template.title,
    ward: template.ward as Ward | null,
    boss,
    affixes: selected,
    corruption,
    ...(rhythm ? { rhythm } : {})
  }
}

function stepTemplate(available: typeof templates, random: { rng: number }) {
  return available[stepRng(random, available.length)]
}
