/**
 * Checks birthday settings with the same rules as the bot's /birthday-admin command.
 * @module api/_lib/birthday
 */

import { checkAddedRoles } from './autorole.js';
import { callDiscord } from './discord.js';
import { loadGuildSettings } from './guildSettings.js';
import { isId, isObject, isWholeNumber } from './leveling.js';

const NOT_VALID = 'The birthday settings are not valid.';
const UNKNOWN_CHANNEL = 10003;

/** Whether a timezone has a name that Node knows. Must match utils/birthdayDates.js in the bot. */
function isKnownTimezone(name) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return /^[a-z]/i.test(name);
  } catch {
    return false;
  }
}

/** Whether the server has a channel. True when Discord can't tell, so an outage never blocks a save. */
export async function hasChannel(guildId, channelId) {
  try {
    return (await callDiscord('GET', `/channels/${channelId}`)).guild_id === guildId;
  } catch (error) {
    return error.code !== UNKNOWN_CHANNEL;
  }
}

const isIdOrNull = value => value === null || isId(value);
const isBoolean = value => typeof value === 'boolean';
const isString = value => typeof value === 'string';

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
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} [changes] - The birthday fields sent by the dashboard
 * @returns {Promise<{status: number, error: string}|null>} The error response to send, or null
 */
export async function checkBirthday(token, guildId, changes) {
  if (changes === undefined) return null;
  const refuse = error => ({ status: 400, error });
  if (!isObject(changes)) return refuse(NOT_VALID);

  for (const [field, rules] of Object.entries(RULES)) {
    if (changes[field] === undefined) continue;
    const broken = rules.find(([isValid]) => !isValid(changes[field]));
    if (broken) return refuse(broken[1]);
  }

  const { birthday: current } = await loadGuildSettings(guildId);
  const next = { ...current, ...changes };
  const needsChannel =
    next.enabled && (changes.enabled !== undefined || changes.channelId !== undefined);
  if (needsChannel && !(next.channelId && (await hasChannel(guildId, next.channelId)))) {
    return refuse('Pick a channel before turning this on.');
  }

  const isNewRole = next.roleId && next.roleId !== current.roleId;
  return checkAddedRoles(token, guildId, isNewRole ? [next.roleId] : []);
}
