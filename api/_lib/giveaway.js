/**
 * Checks giveaways and their settings with the same rules as the bot's /giveaway and
 * /giveaway-settings commands.
 * @module api/_lib/giveaway
 */

import { getGuildRoles } from './autorole.js';
import { ANNOUNCEMENT, TEXT, callDiscord } from './discord.js';
import { isId, isObject, isWholeNumber } from './leveling.js';
import { UserError } from './userError.js';

const MAX_HOST_ROLES = 25;
const NOT_VALID = 'The giveaway settings are not valid.';

const MAX_MINUTES = 60 * 24 * 60;
const MAX_DAYS = 3650;
const UNKNOWN_CHANNEL = 10003;
const MISSING_ACCESS = 50001;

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

function checkFields({ prize, description, durationMinutes, winnerCount, channelId, ...rules }) {
  const { requiredRoleId, minAccountDays, minServerDays } = rules;
  if (
    typeof prize !== 'string' ||
    typeof description !== 'string' ||
    (requiredRoleId !== null && !isId(requiredRoleId))
  ) {
    throw new UserError('The giveaway is not valid.');
  }
  if (!prize.trim()) throw new UserError('Write what the prize is.');
  if (prize.trim().length > 100) throw new UserError('The prize can be up to 100 characters.');
  if (description.length > 2000) {
    throw new UserError('The description can be up to 2,000 characters.');
  }
  if (!isWholeNumber(durationMinutes, 1, MAX_MINUTES)) {
    throw new UserError('Use a duration between 1 minute and 60 days, like 2d 6h.');
  }
  if (!isWholeNumber(winnerCount, 1, 20)) {
    throw new UserError('The number of winners must be a whole number from 1 to 20.');
  }
  if (![minAccountDays, minServerDays].every(days => isWholeNumber(days, 0, MAX_DAYS))) {
    throw new UserError('The days must be a whole number from 0 to 3,650.');
  }
  if (!isId(channelId)) throw new UserError('Pick a channel for the giveaway.');
}

/**
 * Whether a channel is a text or announcement channel of the server, so nobody can post in another
 * server.
 */
async function isTextChannel(guildId, channelId) {
  try {
    const channel = await callDiscord('GET', `/channels/${channelId}`);
    return channel.guild_id === guildId && [TEXT, ANNOUNCEMENT].includes(channel.type);
  } catch (error) {
    if ([UNKNOWN_CHANNEL, MISSING_ACCESS].includes(error.code)) return false;
    throw error;
  }
}

/**
 * Checks a new giveaway before it is stored. Whether the bot can post in the channel is only known
 * when it tries.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} giveaway - The fields sent by the dashboard
 * @returns {Promise<Object>} The fields to save. hostId is the owner of the token
 * @throws {UserError} When the giveaway is not allowed
 */
export async function checkStart(token, guildId, giveaway) {
  if (!isObject(giveaway)) throw new UserError('The giveaway is not valid.');
  checkFields(giveaway);
  const { prize, description, durationMinutes, winnerCount, channelId } = giveaway;
  const { requiredRoleId, minAccountDays, minServerDays } = giveaway;

  let guild;
  let canPost;
  try {
    [guild, canPost] = await Promise.all([
      getGuildRoles(token, guildId),
      isTextChannel(guildId, channelId),
    ]);
  } catch (error) {
    console.error('Error checking a giveaway:', error);
    throw new UserError('Could not check the giveaway with Discord. Try again later.', 502);
  }
  if (!canPost) throw new UserError("I can't post in that channel. Check my permissions there.");
  if (requiredRoleId !== null && !guild.roles.some(({ id }) => id === requiredRoleId)) {
    throw new UserError('That role no longer exists.');
  }

  return {
    hostId: guild.userId,
    prize: prize.trim(),
    description,
    winnerCount,
    channelId,
    requiredRoleId,
    minAccountDays,
    minServerDays,
    endsAt: new Date(Date.now() + durationMinutes * 60_000),
  };
}
