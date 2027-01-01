import { POLL_DELAY } from './animations.js'

const MAX_DELAY = 60 * 60_000

/**
 * Finds out when the list of giveaways can change next: while the bot has something to do, and when
 * a giveaway ends. One that should have ended is asked about less and less often
 * @param {Array<{status: string, endsAt: string, pendingAction: string|null}>} giveaways
 * @param {number} [now]
 * @returns {number|null} Milliseconds to wait before loading again, or null if nothing will change
 */
export function getNextLoad(giveaways, now = Date.now()) {
  if (giveaways.some(({ pendingAction }) => pendingAction)) return POLL_DELAY
  const distances = giveaways
    .filter(({ status }) => status === 'active')
    .map(({ endsAt }) => Math.abs(new Date(endsAt) - now))
  if (distances.length === 0) return null
  return Math.min(Math.max(Math.min(...distances), POLL_DELAY), MAX_DELAY)
}
