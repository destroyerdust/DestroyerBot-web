/**
 * Checks leveling changes with the same rules as the bot's /leveling command.
 * @module api/_lib/leveling
 */

import { checkAddedRoles } from './autorole.js';
import { loadGuildSettings } from './guildSettings.js';

const MAX_ENTRIES = 25;
const NOT_VALID = 'The leveling settings are not valid.';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isId = value => typeof value === 'string' && /^\d{1,20}$/.test(value);
const isWholeNumber = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const isIdList = value => Array.isArray(value) && value.every(isId);
const fits = list => new Set(list).size <= MAX_ENTRIES;

/** For each field, the rules a new value must pass and the error for each. */
const RULES = {
  enabled: [[value => typeof value === 'boolean', NOT_VALID]],
  xpMin: [[value => isWholeNumber(value, 1, 1000), 'XP must be a whole number from 1 to 1,000.']],
  xpMax: [[value => isWholeNumber(value, 1, 1000), 'XP must be a whole number from 1 to 1,000.']],
  cooldownSeconds: [
    [
      value => isWholeNumber(value, 0, 3600),
      'The XP cooldown must be a whole number of seconds from 0 to 3,600.',
    ],
  ],
  announceMode: [[value => ['current', 'fixed', 'off'].includes(value), NOT_VALID]],
  announceChannelId: [[value => value === null || isId(value), NOT_VALID]],
  message: [
    [value => typeof value === 'string', NOT_VALID],
    [value => value.trim().length > 0, 'Write a level-up message.'],
    [value => value.trim().length <= 2000, 'The level-up message can be up to 2,000 characters.'],
  ],
  excludedChannelIds: [
    [isIdList, NOT_VALID],
    [fits, 'You can exclude up to 25 channels. Remove one first.'],
  ],
  excludedRoleIds: [
    [isIdList, NOT_VALID],
    [fits, 'You can exclude up to 25 roles. Remove one first.'],
  ],
  rewards: [
    [
      value =>
        Array.isArray(value) && value.every(reward => isObject(reward) && isId(reward.roleId)),
      NOT_VALID,
    ],
    [
      value => value.every(({ level }) => isWholeNumber(level, 1, 500)),
      'Reward levels must be whole numbers from 1 to 500.',
    ],
    [
      value => new Set(value.map(({ level }) => level)).size === value.length,
      'Each level can have only one reward role.',
    ],
    [
      value => value.length <= MAX_ENTRIES,
      'You can have up to 25 reward roles. Remove one first.',
    ],
  ],
  rewardMode: [[value => ['keepAll', 'highestOnly'].includes(value), NOT_VALID]],
};

/**
 * Checks leveling changes before they are saved. Only fields that were sent are checked, and only
 * new or moved rewards are checked with Discord, so stored values never block a save.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} [changes] - The leveling fields sent by the dashboard
 * @returns {Promise<{status: number, error: string}|null>} The error response to send, or null
 */
export async function checkLeveling(token, guildId, changes) {
  if (changes === undefined) return null;
  const refuse = error => ({ status: 400, error });
  if (!isObject(changes)) return refuse(NOT_VALID);

  const sent = (...fields) => fields.some(field => changes[field] !== undefined);
  for (const [field, rules] of Object.entries(RULES)) {
    const broken = sent(field) && rules.find(([isValid]) => !isValid(changes[field]));
    if (broken) return refuse(broken[1]);
  }

  const { leveling: current } = await loadGuildSettings(guildId);
  const next = { ...current, ...changes };
  if (sent('xpMin', 'xpMax') && next.xpMin > next.xpMax) {
    return refuse("Minimum XP can't be higher than maximum XP.");
  }
  if (
    sent('announceMode', 'announceChannelId') &&
    next.announceMode === 'fixed' &&
    !next.announceChannelId
  ) {
    return refuse('Pick a channel for level-up messages.');
  }

  // A role moved to another level counts as new, or a user could make a role above them easy to earn
  const isStored = ({ level, roleId }) =>
    current.rewards.some(reward => reward.level === level && reward.roleId === roleId);
  const added = next.rewards.filter(reward => !isStored(reward));
  return checkAddedRoles(
    token,
    guildId,
    added.map(({ roleId }) => roleId)
  );
}
