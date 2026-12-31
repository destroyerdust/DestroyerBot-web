/**
 * Reads and changes the XP of members, in the collection the bot also uses.
 * @module api/_lib/memberLevels
 */

import MemberLevel from '../../models/MemberLevel.js';
import ScheduledJob from '../../models/ScheduledJob.js';
import { applyChange } from './levels.js';

const MEMBERS_PER_PAGE = 10;
const DUPLICATE_KEY = 11000;

/**
 * Gets one page of the leaderboard, or the last page if there are fewer. The order and the hidden
 * members are the same as in the bot's /leaderboard.
 *
 * @param {string} guildId - Discord guild (server) ID
 * @param {number} wantedPage - Starts at 1
 * @returns {Promise<{page: number, pages: number, members: Array<{userId: string, xp: number, position: number}>}>}
 */
export async function getPage(guildId, wantedPage) {
  const ranked = { guildId, inGuild: true, xp: { $gt: 0 } };
  const count = await MemberLevel.countDocuments(ranked);
  const pages = Math.max(1, Math.ceil(count / MEMBERS_PER_PAGE));
  const page = Math.min(wantedPage, pages);
  const skipped = (page - 1) * MEMBERS_PER_PAGE;
  const stored = await MemberLevel.find(ranked)
    .sort({ xp: -1, userId: 1 })
    .skip(skipped)
    .limit(MEMBERS_PER_PAGE)
    .lean();
  const members = stored.map(({ userId, xp }, index) => ({
    userId,
    xp,
    position: skipped + index + 1,
  }));
  return { page, pages, members };
}

/**
 * @param {string} guildId - Discord guild (server) ID
 * @param {string[]} userIds
 * @returns {Promise<Map<string, number>>} XP by user ID. Members without a record are left out
 */
export async function getXp(guildId, userIds) {
  const stored = await MemberLevel.find({ guildId, userId: { $in: userIds } }).lean();
  return new Map(stored.map(({ userId, xp }) => [userId, xp]));
}

/** Asks the bot to update the reward roles. The XP is already saved, so a failure is only reported. */
async function queueRoles(guildId, userId, wasLowered) {
  try {
    await ScheduledJob.create({
      type: 'leveling-rewards',
      guildId,
      runAt: new Date(),
      data: { userId, wasLowered },
    });
    return true;
  } catch (error) {
    console.error('Error storing a reward role job:', error);
    return false;
  }
}

/**
 * Saves the new XP if the stored XP is still the one it was calculated from.
 * The bot decides joinedAt and inGuild, so they are only set on a new record.
 */
async function saveIfUnchanged(ids, member, stored, xp) {
  if (stored) {
    const { matchedCount } = await MemberLevel.updateOne({ ...ids, xp: stored.xp }, { $set: { xp } });
    return matchedCount === 1;
  }
  try {
    await MemberLevel.create({
      ...ids,
      xp,
      joinedAt: member.joinedAt,
      inGuild: !member.isPending,
    });
    return true;
  } catch (error) {
    if (error.code === DUPLICATE_KEY) return false;
    throw error;
  }
}

/**
 * Changes a member's XP and has the bot update their reward roles.
 *
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} member - The member, from getMember
 * @param {Object} change - See applyChange
 * @param {number} maxLevel - The highest level a manager can give
 * @returns {Promise<{xp: number, rolesQueued: boolean}>}
 * @throws {UserError} When the change is not allowed
 */
export async function changeXp(guildId, member, change, maxLevel) {
  const ids = { guildId, userId: member.userId };
  // The bot may add XP between the read and the save. Each retry means that someone else's save
  // succeeded, so this ends
  for (;;) {
    const stored = await MemberLevel.findOne(ids).lean();
    const before = stored?.xp ?? 0;
    const xp = applyChange(before, change, maxLevel);
    if (await saveIfUnchanged(ids, member, stored, xp)) {
      return { xp, rolesQueued: await queueRoles(guildId, member.userId, xp < before) };
    }
  }
}

/**
 * Deletes a member's XP and has the bot remove their reward roles.
 *
 * @param {string} guildId - Discord guild (server) ID
 * @param {string} userId - Discord user ID
 * @returns {Promise<{xp: number, rolesQueued: boolean}>}
 */
export async function resetXp(guildId, userId) {
  await MemberLevel.deleteOne({ guildId, userId });
  return { xp: 0, rolesQueued: await queueRoles(guildId, userId, true) };
}
