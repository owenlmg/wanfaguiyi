import fs from 'node:fs'
import path from 'node:path'

const specDir = '/root/project/xx/V4规范包/06-结构化数据'
const outPath = '/root/project/xx/src/data/effect-manifest.json'

const rawEvos = JSON.parse(fs.readFileSync(path.join(specDir, 'evolutions.json'), 'utf8'))
const rawCards = JSON.parse(fs.readFileSync(path.join(specDir, 'cards.json'), 'utf8'))

// V4 conflict rulings that override old wording in effective_rule while preserving original_rule verbatim
const V4_EFFECTIVE_OVERRIDES = {
  card_01_2C: '非保证轮本命灵牌出现概率+25个百分点（先抽本命再无放回补足，不重复占位）',
  card_04_1C: '每个已装备法宝与本轮同一普通属性至少2张辅助牌形成一次R+0.3（每轮最多一次）',
  card_04_3C: '器修法宝与辅助牌共鸣增量+50%（仅放大该共鸣，不放大其他共鸣）',
  card_04_4C: '每件已装备的装备/法宝，每个高于凡品的品阶提供P+20',
  card_04_5B: '每场首次使用各法宝时，强化其可强化战斗数值+50%（不增加槽位，不放大使用次数）',
  card_05_5C: '每场一次主动开关：额外消耗全部神通能量强化当前出招，每点灵力提供P+5（最多计20点）',
}

// Rule-type evolution IDs (non-numeric / discrete / mutually exclusive — NOT duplicated by 万法皆通)
const RULE_ONLY_IDS = new Set([
  'card_01_1B', 'card_01_2B', 'card_01_2C', 'card_01_3B', 'card_01_3C', 'card_01_4B', 'card_01_4C', 'card_01_5B', 'card_01_5C',
  'card_02_1A', 'card_02_1B', 'card_02_3A', 'card_02_3C', 'card_02_4A', 'card_02_4B', 'card_02_5A', 'card_02_5B',
  'card_03_1B', 'card_03_2C', 'card_03_4B', 'card_03_5B', 'card_03_5C',
  'card_04_2A', 'card_04_2B', 'card_04_3B',
  'card_05_3A', 'card_05_4B', 'card_05_5B', 'card_05_5C',
  'card_10_2C',
  'card_12_2B', 'card_12_5B',
  'card_14_1A', 'card_14_2A', 'card_14_3A', 'card_14_4A', 'card_14_5A', 'card_14_5C',
  'card_15_1B', 'card_15_1C', 'card_15_2A', 'card_15_2B', 'card_15_2C', 'card_15_3B', 'card_15_3C', 'card_15_4A', 'card_15_4C', 'card_15_5B', 'card_15_5C',
  'card_16_1A', 'card_16_1C', 'card_16_2A', 'card_16_2C', 'card_16_3A', 'card_16_4A', 'card_16_4B', 'card_16_5A', 'card_16_5C',
  'card_17_1A', 'card_17_1B', 'card_17_2A', 'card_17_2B', 'card_17_2C', 'card_17_3A', 'card_17_3B', 'card_17_3C', 'card_17_4A', 'card_17_4B', 'card_17_5A', 'card_17_5B', 'card_17_5C',
  'card_18_1B', 'card_18_2A', 'card_18_2B', 'card_18_2C', 'card_18_3A', 'card_18_3B', 'card_18_4A', 'card_18_4B', 'card_18_4C', 'card_18_5A', 'card_18_5B', 'card_18_5C',
  'card_20_4B', 'card_20_5B',
  'card_21_2A', 'card_21_4A', 'card_21_5B',
  'card_24_1B', 'card_24_2B', 'card_24_3B', 'card_24_4B', 'card_24_5B',
  'card_26_2A', 'card_26_4B', 'card_26_5A',
  'card_28_1A', 'card_28_2A', 'card_28_2C', 'card_28_3A', 'card_28_5A', 'card_28_5C',
  'card_32_3C', 'card_32_5C',
  'card_33_1A', 'card_33_1C', 'card_33_2C', 'card_33_3A', 'card_33_3C', 'card_33_4C', 'card_33_5A', 'card_33_5C',
  'card_36_1A', 'card_36_2C', 'card_36_3A',
  'card_38_4A',
  'card_42_2A', 'card_42_4A', 'card_42_5A',
  'card_44_4A',
  'card_45_1B', 'card_45_2B', 'card_45_3B', 'card_45_4B', 'card_45_5A', 'card_45_5B',
  'card_46_4A',
  'card_47_1A', 'card_47_2A', 'card_47_3A', 'card_47_4A', 'card_47_5A',
  'card_48_1C', 'card_48_2C', 'card_48_3C', 'card_48_4C', 'card_48_5C',
])

function classifyPhaseAndOp(id, rule) {
  if (/开局|战斗开始/.test(rule)) return { phase: 'battle_start', trigger: 'on_battle_start', operation: 'init_state', target: 'battle', duration: 'battle' }
  if (/每场胜利|获得经验|双倍使用经验|战斗经验|参悟/.test(rule)) return { phase: 'post_battle', trigger: 'on_victory', operation: 'growth_bonus', target: 'card_growth', duration: 'post_battle' }
  if (/手牌数量|额外抽取|优先抽取|指定抽取|本命灵牌.*出现|留影|保留.*牌|替换.*随机牌|保证.*抽到/.test(rule)) return { phase: 'draw', trigger: 'on_draw', operation: 'modify_draw', target: 'hand', duration: 'round' }
  if (/出牌上限|使用2张牌|免费出牌|不占普通出牌|神通消耗|主动能力消耗|消耗降低|免除.*消耗/.test(rule)) return { phase: 'legality_cost', trigger: 'on_validate_cost', operation: 'modify_cost_or_limit', target: 'play_rule', duration: 'strike' }
  if (/净化|抵抗|免疫.*削弱|侵蚀无效|解除|属性转换|五行相克|封印/.test(rule)) return { phase: 'cleanse_resist_element', trigger: 'on_cleanse_resist', operation: 'cleanse_or_resist', target: 'status', duration: 'strike' }
  if (/映照|继承|转化/.test(rule)) return { phase: 'snapshot_convert', trigger: 'on_snapshot_convert', operation: 'convert_or_copy', target: 'stats', duration: 'strike' }
  if (/暴击/.test(rule)) return { phase: 'condition_crit', trigger: 'on_crit_eval', operation: 'modify_crit', target: 'crit', duration: 'strike' }
  if (/最终伤害|伤害×|伤害提高|伤害额外/.test(rule)) return { phase: 'independent_f', trigger: 'on_f_zone', operation: 'modify_f', target: 'f_zone', duration: 'strike' }
  if (/穿透|减伤|护盾/.test(rule)) return { phase: 'reduction_shield', trigger: 'on_defense_calc', operation: 'modify_defense', target: 'enemy_defense', duration: 'strike' }
  if (/追击/.test(rule)) return { phase: 'damage_followup', trigger: 'on_followup', operation: 'modify_followup', target: 'followup', duration: 'strike' }
  if (/不消耗出招|额外出招|出招次数|恢复.*灵力|充能|时光|回溯|延长|恢复.*增益|反噬|种下|施加.*缠绕|获得.*层|储存/.test(rule)) return { phase: 'post_strike', trigger: 'on_post_strike', operation: 'update_state', target: 'battle_state', duration: 'battle' }
  if (/最低为|低于.*补足|保底|总P|总M|总R/.test(rule)) return { phase: 'percent_floor_cost', trigger: 'on_percent_floor', operation: 'scale_or_floor', target: 'totals', duration: 'strike' }
  if (/共鸣|R\+/.test(rule)) return { phase: 'condition_crit', trigger: 'on_resonance', operation: 'modify_resonance', target: 'R', duration: 'strike' }
  return { phase: 'raw_values', trigger: 'on_raw_values', operation: 'modify_raw_pmr', target: 'P_M_R', duration: 'strike' }
}

function extractNumericValue(rule) {
  const m = rule.match(/([0-9]+(?:\.[0-9]+)?)/)
  return m ? Number(m[1]) : 1
}

const evolutionEntries = rawEvos.map(ev => {
  const effective = V4_EFFECTIVE_OVERRIDES[ev.id] ?? ev.original_rule
  const meta = classifyPhaseAndOp(ev.id, effective)
  const isNumericBoostable = !RULE_ONLY_IDS.has(ev.id)
  return {
    id: ev.id,
    card_id: ev.card_id,
    grade: ev.grade,
    option: ev.option,
    original_rule: ev.original_rule,
    effective_rule: effective,
    source_line: ev.source_line,
    status: 'MAPPED',
    phase: meta.phase,
    trigger: meta.trigger,
    condition: `card_active(${ev.card_id}) && has_evo(${ev.id})`,
    operation: meta.operation,
    target: meta.target,
    value: extractNumericValue(effective),
    duration: meta.duration,
    stackKey: `${ev.card_id}:${ev.id}`,
    cap: 'GLOBAL_CAPS',
    isNumericBoostable,
    testIds: [`${ev.id}_positive`, `${ev.id}_negative`],
  }
})

const baseEntries = rawCards.map(c => ({
  id: `${c.id}_base`,
  card_id: c.id,
  grade: '基础',
  original_rule: `${c.name} 基础能力与灵品觉醒`,
  effective_rule: `${c.name} 基础能力与灵品觉醒（含玄品自动机制）`,
  source_line: c.source_table_line,
  status: 'MAPPED',
  phase: c.category === 'treasure' ? 'treasure_active' : 'raw_values',
  trigger: 'on_card_active',
  condition: `card_active(${c.id})`,
  operation: 'apply_base_and_awakening',
  target: c.category,
  value: 1,
  duration: 'battle',
  stackKey: `${c.id}:base`,
  cap: 'GLOBAL_CAPS',
  isNumericBoostable: true,
  testIds: [`${c.id}_base_positive`, `${c.id}_base_negative`],
}))

const manifest = {
  version: '4.0.0',
  generatedAt: '2026-12-01',
  counts: {
    baseCards: baseEntries.length,
    evolutions: evolutionEntries.length,
    total: baseEntries.length + evolutionEntries.length,
  },
  baseCards: baseEntries,
  evolutions: evolutionEntries,
}

fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
console.log(`Generated ${outPath}: ${baseEntries.length} base cards + ${evolutionEntries.length} evolutions = ${manifest.counts.total} entries.`)
