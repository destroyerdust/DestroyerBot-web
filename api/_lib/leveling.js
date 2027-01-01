import { checkAddedRoles } from './autorole.js';
import {
  checkFields,
  isBoolean,
  isId,
  isIdOrNull,
  isObject,
  isString,
  isWholeNumber,
} from './checks.js';
import { MAX_LEVEL } from './levels.js';
import { UserError } from './userError.js';

const MAX_ENTRIES = 25;
const NOT_VALID = 'The leveling settings are not valid.';

const isIdList = value => Array.isArray(value) && value.every(isId);
const fits = list => new Set(list).size <= MAX_ENTRIES;

const RULES = {
  enabled: [[isBoolean, NOT_VALID]],
  xpMin: [[value => isWholeNumber(value, 1, 1000), 'XP must be a whole number from 1 to 1,000.']],
  xpMax: [[value => isWholeNumber(value, 1, 1000), 'XP must be a whole number from 1 to 1,000.']],
  cooldownSeconds: [
    [
      value => isWholeNumber(value, 0, 3600),
      'The XP cooldown must be a whole number of seconds from 0 to 3,600.',
    ],
  ],
  announceMode: [[value => ['current', 'fixed', 'off'].includes(value), NOT_VALID]],
  announceChannelId: [[isIdOrNull, NOT_VALID]],
  message: [
    [isString, NOT_VALID],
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
      'You can have up to 25 rewards. Remove one first.',
    ],
  ],
  rewardMode: [[value => ['keepAll', 'highestOnly'].includes(value), NOT_VALID]],
  maxLevel: [
    [
      value => isWholeNumber(value, 1, MAX_LEVEL),
      `The maximum level must be a whole number from 1 to ${MAX_LEVEL}.`,
    ],
  ],
};

/**
 * Checks leveling changes before they are saved. Only fields that were sent are checked, and only
 * new or moved rewards are checked with Discord, so stored values never block a save.
 *
 * @param {Object} changes - The leveling fields sent by the dashboard
 * @param {Object} current - The stored leveling settings
 * @param {{token: string, guildId: string}} access
 * @returns {Promise<Object>} The changes to save
 * @throws {UserError} When a change is not allowed
 */
export async function checkLeveling(changes, current, { token, guildId }) {
  if (!isObject(changes)) throw new UserError(NOT_VALID);
  checkFields(RULES, changes);

  const sent = (...fields) => fields.some(field => changes[field] !== undefined);
  const next = { ...current, ...changes };
  if (sent('xpMin', 'xpMax') && next.xpMin > next.xpMax) {
    throw new UserError("Minimum XP can't be higher than maximum XP.");
  }
  if (
    sent('announceMode', 'announceChannelId') &&
    next.announceMode === 'fixed' &&
    !next.announceChannelId
  ) {
    throw new UserError('Pick a channel for level-up messages.');
  }

  const hasSameLevelAndRole = ({ level, roleId }) =>
    current.rewards.some(reward => reward.level === level && reward.roleId === roleId);
  const newOrMoved = next.rewards.filter(reward => !hasSameLevelAndRole(reward));
  await checkAddedRoles(
    token,
    guildId,
    newOrMoved.map(({ roleId }) => roleId)
  );
  return changes;
}
