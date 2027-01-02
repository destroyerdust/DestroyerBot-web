import { test } from 'node:test'
import assert from 'node:assert/strict'
import { POLL_DELAY, POLL_OFFLINE_DELAY } from '../src/utils/animations.js'
import { getPanelDelay } from '../src/utils/ticketPanelPolling.js'

test('the panel is checked until the bot is done, and less often while the bot is late', () => {
  assert.equal(getPanelDelay({ isPending: true, isLate: false }), POLL_DELAY)
  assert.equal(getPanelDelay({ isPending: false, isLate: true }), POLL_OFFLINE_DELAY)
  assert.equal(getPanelDelay({ isPending: false, isLate: false }), null)
})
