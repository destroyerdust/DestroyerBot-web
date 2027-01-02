import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getNextLoad } from '../src/utils/giveawayPolling.js'

const NOW = Date.parse('2027-06-15T12:00:00Z')
const MINUTE = 60_000
const active = endsIn => ({ status: 'active', endsAt: new Date(NOW + endsIn).toISOString() })

test('the list loads again when the bot has work, and when a giveaway ends', () => {
  for (const [giveaways, expected] of [
    [[], null],
    [[{ status: 'ended', endsAt: new Date(NOW).toISOString() }], null],
    [[{ ...active(MINUTE), pendingAction: 'end' }], 3000],
    [[active(20 * MINUTE), active(10 * MINUTE)], 10 * MINUTE],
    [[active(1000)], 3000],
    // The bot needs a moment to end it. If it is offline, the page asks less and less often
    [[active(-1000)], 3000],
    [[active(-10 * MINUTE)], 10 * MINUTE],
    // The bot did not do a request in time, and does it once it is back
    [[{ ...active(20 * MINUTE), status: 'starting', isLate: true }], MINUTE],
    [[{ status: 'ended', endsAt: new Date(NOW).toISOString(), isLate: true }], MINUTE],
    // A browser runs a timer of more than 24 days at once
    [[active(60 * 24 * 60 * MINUTE)], 60 * MINUTE],
  ]) {
    assert.equal(getNextLoad({ giveaways, hasMoreNames: false }, NOW), expected)
  }
  assert.equal(getNextLoad({ giveaways: [], hasMoreNames: true }, NOW), 3000)
})
