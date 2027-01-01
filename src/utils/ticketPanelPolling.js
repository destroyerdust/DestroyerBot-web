import { POLL_DELAY, POLL_OFFLINE_DELAY } from './animations.js'

/**
 * @param {{isPending: boolean, isLate: boolean}} panel - From api/_guilds/ticketPanel.js
 * @returns {number|null} How many milliseconds to wait before asking again, or null when the bot is done
 */
export const getPanelDelay = ({ isPending, isLate }) => {
  if (isPending) return POLL_DELAY
  return isLate ? POLL_OFFLINE_DELAY : null
}
