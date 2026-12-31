import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyChange, levelOf, levelStart } from '../api/_lib/levels.js'

// The bot's tests use the same totals. Both must change together
const STARTS = [
  [0, 0],
  [1, 100],
  [2, 255],
  [5, 1150],
  [10, 4675],
  [500, 213_996_250],
  [838, 996_664_825],
]

const change = (xp, operation, unit, amount, maxLevel = 500) =>
  applyChange(xp, { operation, unit, amount }, maxLevel)

test('each level starts at the same total as in the bot', () => {
  for (const [level, xp] of STARTS) {
    assert.equal(levelStart(level), xp)
    assert.equal(levelOf(xp), level)
    if (level > 0) assert.equal(levelOf(xp - 1), level - 1)
  }
  assert.equal(levelOf(1_000_000_000), 838)
})

test('XP changes stay between 0 and the limit, and can pass the maximum level', () => {
  assert.equal(change(50, 'add', 'xp', 30), 80)
  assert.equal(change(50, 'remove', 'xp', 30), 20)
  assert.equal(change(50, 'remove', 'xp', 60), 0)
  assert.equal(change(50, 'set', 'xp', 0), 0)
  assert.equal(change(999_999_999, 'add', 'xp', 5), 1_000_000_000)
  assert.equal(change(0, 'set', 'xp', 4675, 5), 4675)
})

test('level changes land at the start of the new level', () => {
  assert.equal(change(1200, 'add', 'levels', 5), 4675)
  assert.equal(change(4700, 'remove', 'levels', 5), 1150)
  assert.equal(change(1200, 'set', 'levels', 10), 4675)
  assert.equal(change(1200, 'set', 'levels', 5), 1150)
  assert.equal(change(1200, 'set', 'levels', 0), 0)
  assert.equal(change(300, 'remove', 'levels', 9), 0)
})

test('adding levels stops at the maximum and never lowers anyone', () => {
  assert.equal(change(1200, 'add', 'levels', 50, 10), 4675)
  assert.equal(change(4700, 'add', 'levels', 1, 10), 4700)
  assert.equal(change(4700, 'add', 'levels', 1, 5), 4700)
})

test('setting a level above the maximum is refused, but removing levels always works', () => {
  assert.throws(() => change(0, 'set', 'levels', 11, 10), { message: 'The maximum level is 10.' })
  assert.equal(change(0, 'set', 'levels', 10, 10), 4675)
  assert.equal(change(213_996_250, 'remove', 'levels', 490, 5), 4675)
})
