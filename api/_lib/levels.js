/**
 * The level rules. The bot has the same ones in its utils/leveling.js, so change both together.
 * @module api/_lib/levels
 */

import { UserError } from './userError.js';

export const MAX_XP = 1_000_000_000;

/** The highest level that starts below MAX_XP */
export const MAX_LEVEL = 838;

/**
 * The total XP at which a level starts. This is the sum of 5n² + 50n + 100 for every level before it.
 *
 * @param {number} level
 * @returns {number}
 */
export const levelStart = level =>
  (5 * level * (level - 1) * (2 * level - 1)) / 6 + 25 * level * (level - 1) + 100 * level;

/**
 * @param {number} xp
 * @returns {number} The level that this XP total is in
 */
export function levelOf(xp) {
  let level = 0;
  while (levelStart(level + 1) <= xp) level++;
  return level;
}

/**
 * Works out a member's XP after a manager changes it. A level change lands at the start of the level.
 *
 * @param {number} xp - The XP they have now
 * @param {{operation: 'add'|'remove'|'set', unit: 'xp'|'levels', amount: number}} change
 * @param {number} maxLevel - The highest level a manager can give. XP changes can pass it
 * @returns {number} The new XP
 * @throws {UserError} When setting a level above the maximum
 */
export function applyChange(xp, { operation, unit, amount }, maxLevel) {
  if (unit === 'xp') {
    const wanted = { add: xp + amount, remove: xp - amount, set: amount }[operation];
    return Math.max(0, Math.min(wanted, MAX_XP));
  }

  const level = levelOf(xp);
  if (operation === 'add') {
    return level >= maxLevel ? xp : levelStart(Math.min(level + amount, maxLevel));
  }
  if (operation === 'remove') return levelStart(Math.max(0, level - amount));
  if (amount > maxLevel) throw new UserError(`The maximum level is ${maxLevel}.`);
  return levelStart(amount);
}
