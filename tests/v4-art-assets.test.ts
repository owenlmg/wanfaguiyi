import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { ENEMIES_44 } from '../src/data/enemies'

test('Each opponent uses a distinct local WebP illustration', () => {
  const hashes = new Set<string>()
  for (const enemy of ENEMIES_44) {
    assert.equal(enemy.artPath, `/art/enemies/${enemy.id}.webp`)
    const asset = readFileSync(new URL('../public' + enemy.artPath, import.meta.url))
    assert.equal(asset.toString('ascii', 8, 12), 'WEBP')
    hashes.add(createHash('sha256').update(asset).digest('hex'))
  }
  assert.equal(hashes.size, 44)
})
