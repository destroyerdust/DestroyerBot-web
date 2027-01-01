/**
 * Checks giveaways and their settings with the same rules as the bot's /giveaway and
 * /giveaway-settings commands.
 * @module api/_lib/giveaway
 */

import { isId, isObject } from './leveling.js';

const MAX_HOST_ROLES = 25;
const NOT_VALID = 'The giveaway settings are not valid.';

/**
 * Checks giveaway settings before they are saved. Only fields that were sent are checked.
 *
 * @param {Object} [changes] - The giveaway fields sent by the dashboard
 * @returns {{status: number, error: string}|null} The error response to send, or null
 */
export function checkGiveaway(changes) {
  if (changes === undefined) return null;
  const refuse = error => ({ status: 400, error });
  if (!isObject(changes)) return refuse(NOT_VALID);

  const { hostRoleIds = [], dmWinners = false } = changes;
  if (
    !Array.isArray(hostRoleIds) ||
    !hostRoleIds.every(isId) ||
    typeof dmWinners !== 'boolean'
  ) {
    return refuse(NOT_VALID);
  }
  if (new Set(hostRoleIds).size > MAX_HOST_ROLES) {
    return refuse('You can have up to 25 host roles. Remove one first.');
  }
  return null;
}
