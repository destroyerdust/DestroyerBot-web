/**
 * Checks birthday settings with the same rules as the bot's /birthday-admin command.
 * @module api/_lib/birthday
 */

import { checkAddedRoles } from './autorole.js';
import {
  checkFields,
  hasChannel,
  isBoolean,
  isIdOrNull,
  isObject,
  isString,
  isWholeNumber,
} from './checks.js';
import { UserError } from './userError.js';

const NOT_VALID = 'The birthday settings are not valid.';

/** Whether a timezone has a name that Node knows. Must match utils/birthdayDates.js in the bot. */
function isKnownTimezone(name) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return /^[a-z]/i.test(name);
  } catch {
    return false;
  }
}

const RULES = {
  enabled: [[isBoolean, NOT_VALID]],
  channelId: [[isIdOrNull, NOT_VALID]],
  message: [
    [isString, NOT_VALID],
    [value => value.trim().length > 0, 'Write a birthday message.'],
    [value => value.trim().length <= 1000, 'The birthday message can be up to 1,000 characters.'],
  ],
  hour: [[value => isWholeNumber(value, 0, 23), 'The hour must be a whole number from 0 to 23.']],
  timezone: [
    [isString, NOT_VALID],
    [isKnownTimezone, "I don't know that timezone. Pick one from the list."],
  ],
  roleId: [[isIdOrNull, NOT_VALID]],
  showAge: [[isBoolean, NOT_VALID]],
};

/**
 * Checks birthday changes before they are saved. Only fields that were sent are checked, and only a
 * new role, and the channel when it is needed, are checked with Discord, so stored values never
 * block a save.
 *
 * @param {Object} changes - The birthday fields sent by the dashboard
 * @param {Object} current - The stored birthday settings
 * @param {{token: string, guildId: string}} access
 * @returns {Promise<Object>} The changes to save
 * @throws {UserError} When a change is not allowed
 */
export async function checkBirthday(changes, current, { token, guildId }) {
  if (!isObject(changes)) throw new UserError(NOT_VALID);
  checkFields(RULES, changes);

  const next = { ...current, ...changes };
  const needsChannel =
    next.enabled && (changes.enabled !== undefined || changes.channelId !== undefined);
  if (needsChannel && !(next.channelId && (await hasChannel(guildId, next.channelId)))) {
    throw new UserError('Pick a channel before turning this on.');
  }

  const isNewRole = next.roleId && next.roleId !== current.roleId;
  await checkAddedRoles(token, guildId, isNewRole ? [next.roleId] : []);
  return changes;
}
