import { POLL_DELAY, POLL_MAX_DELAY, POLL_OFFLINE_DELAY } from './animations.js'

/**
 * Finds out when the list of giveaways can change next: while the bot has something to do or
 * names are missing, and when a giveaway ends. One that should have ended is asked about less and less often
 * @param {Object} list - The response of api/_guilds/giveaways.js
 * @param {number} [now]
 * @returns {number|null} Milliseconds to wait before loading again, or null if nothing will change
 */
export function getNextLoad({ giveaways, hasMoreNames }, now = Date.now()) {
  if (hasMoreNames || giveaways.some(({ pendingAction }) => pendingAction)) return POLL_DELAY
  if (giveaways.some(({ status }) => status === 'starting')) return POLL_OFFLINE_DELAY
  const distances = giveaways
    .filter(({ status }) => status === 'active')
    .map(({ endsAt }) => Math.abs(new Date(endsAt) - now))
  if (distances.length === 0) return null
  return Math.min(Math.max(Math.min(...distances), POLL_DELAY), POLL_MAX_DELAY)
}
