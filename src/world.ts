import templates from './enemies.json'
import realms from './realms.json'
import progression from './progression.json'
import rawAffixes from './enemy-affixes.json'

export type Ward = { cut: number; kind: string; value?: string }
export type Affix = { id: string; name: string; text: string; minRealm: number; factor: number; ward?: Ward }
const affixes: Affix[] = rawAffixes
export type Encounter = {
  stage: number; template: string; type: string; name: string; realm: string; target: string;
  art: string; title: string; ward: Ward | null; boss: boolean; affixes: Affix[];
}
export { progression, realms }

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
export function encounterFor(seed: string, stage: number): Encounter {
  const chapter = chapterFor(stage)
  const rank = Math.floor(stage % progression.stagesPerRealm / progression.stagesPerRank)
  const boss = (stage + 1) % progression.stagesPerRealm === 0
  const random = { rng: seedHash(seed + '|enemy|' + stage) }
  const available = templates.filter(template => template.minRealm <= chapter && (!boss || template.bossTemplate))
  const template = stage === 0 ? templates[0] : stepTemplate(available, random)
  const extra = affixes.filter(affix => affix.minRealm <= chapter)
  const selected: Affix[] = []
  const count = Math.min(extra.length, boss ? 2 : chapter >= 3 ? 1 + stepRng(random, 2) : chapter >= 1 || stage >= 5 && stepRng(random, 4) === 0 ? 1 : 0)
  for (let i = 0; i < count; i++) selected.push(extra.splice(stepRng(random, extra.length), 1)[0])
  const { base, linear, quadraticDivisor, cubicDivisor, bossPercent, endlessStart, endlessQuadraticDivisor } = progression.target
  const n = BigInt(stage)
  const anchor = BigInt(endlessStart)
  const mortal = n < anchor ? n : anchor
  const tail = n - mortal
  const curve = mortal * mortal * mortal / BigInt(cubicDivisor) +
    3n * anchor * anchor * tail / BigInt(cubicDivisor) + tail * tail / BigInt(endlessQuadraticDivisor)
  let target = (BigInt(base) + BigInt(linear) * n + n * n / BigInt(quadraticDivisor) + curve)
      * BigInt(realmFor(chapter).scale) * BigInt(template.factor) / 10000n
  if (boss) target = target * BigInt(bossPercent) / 100n
  for (const affix of selected) target = target * BigInt(affix.factor) / 100n
  return {
    stage, template: template.id, type: template.type, name: template.name,
    realm: realmName(chapter) + progression.ranks[rank], target: String(target), art: template.art,
    title: template.title, ward: template.ward, boss, affixes: selected
  }
}
function stepTemplate(available: typeof templates, random: {rng:number}) {
  return available[stepRng(random, available.length)]
}
