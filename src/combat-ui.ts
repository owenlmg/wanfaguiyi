/** Round decimal text without converting combat values to floating point. */
export function formatMultiplier(value: string | undefined) {
  if (value === undefined) return '—'
  const [whole, fraction = ''] = value.split('.')
  const digits = fraction.padEnd(3, '0')
  const rounded = BigInt(whole) * 100n + BigInt(digits.slice(0, 2)) + (digits[2] >= '5' ? 1n : 0n)
  return String(rounded / 100n) + '.' + String(rounded % 100n).padStart(2, '0')
}

export function formatSettlement(line: string) {
  return line.replace(/\b\d+\.\d{3,}\b/g, match => formatMultiplier(match))
}

export function formatScoreGain(field: 'p' | 'm', previous: string, current: string) {
  const fixed = (value: string) => {
    const neg = value.startsWith('-')
    const clean = neg ? value.slice(1) : value
    const [whole, fraction = ''] = clean.split('.')
    const scaled = BigInt(whole || '0') * 10000n + BigInt(fraction.padEnd(4, '0').slice(0, 4))
    return neg ? -scaled : scaled
  }
  const gain = fixed(current) - fixed(previous)
  if (gain === 0n) return undefined
  const sign = gain < 0n ? '-' : '+'
  const abs = gain < 0n ? -gain : gain
  if (field === 'p') return sign + abs / 10000n
  const fraction = (abs % 10000n).toString().padStart(4, '0')
  const formatted = formatMultiplier((abs / 10000n) + '.' + fraction)
  return formatted === '0.00' ? undefined : sign + formatted.replace(/0+$/, '').replace(/\.$/, '')
}

export function formatCardText(text: string) {
  return text.replace(/抵消减伤\s*(\d+)\s*个百分点/g, '破障 $1%')
}

export function formatEffectBadge(op: string, text: string) {
  if ((text.startsWith('+') || text.startsWith('-')) && (op === 'm' || op === 'mPerRes')) return 'M' + text
  if ((text.startsWith('+') || text.startsWith('-')) && op === 'resBoost') return 'R' + text
  if (text.startsWith('×') && op === 'rForce') return 'R' + text
  if (text.startsWith('-') && op === 'echo') return '伤' + text
  return text
}
