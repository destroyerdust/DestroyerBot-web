/**
 * @module api/_guilds/giveaways
 */

import mongoose from 'mongoose';
import Giveaway from '../../models/Giveaway.js';
import GiveawayEntry from '../../models/GiveawayEntry.js';
import {
  createRequest,
  describeRequest,
  sendRequest,
  stillWorking,
  wakeBot,
} from '../_lib/botRequest.js';
import { isId } from '../_lib/checks.js';
import { getMember } from '../_lib/discord.js';
import { checkStart } from '../_lib/giveaway.js';
import { UserError } from '../_lib/userError.js';

const OPEN = ['starting', 'active'];
const MAX_OPEN = 10;
const MAX_FINISHED = 25;
const MINUTE = 60_000;
const KEEP_AFTER_END = 30 * 24 * 60 * MINUTE;

const giveawayNotFound = () => new UserError("That giveaway doesn't exist.", 404);
const notAWinner = () => new UserError("That member isn't a current winner of this giveaway.");

/** Filters on the guild too, so an admin can't reach the giveaways of another server. */
function giveawayFilter(guildId, id) {
  // The body is JSON, so an ID can be an object with a query operator
  if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) throw giveawayNotFound();
  return { _id: id, guildId };
}

const jobFor = (guildId, giveawayId) => ({
  type: 'giveaway-request',
  guildId,
  data: { giveawayId },
});

async function explainRefusal(filter, action, userId) {
  const giveaway = await Giveaway.findOne(filter).lean();
  if (!giveaway) return giveawayNotFound();
  const { status, winnerIds } = giveaway;
  if (action === 'reroll') {
    if (status === 'active') {
      return new UserError('This giveaway is still running. End it first.', 409);
    }
    if (status === 'cancelled' || status === 'failed') {
      return new UserError('This giveaway has no winners to replace.', 409);
    }
    if (userId && !winnerIds.includes(userId)) return notAWinner();
  } else if (!OPEN.includes(status)) {
    return new UserError('This giveaway has ended.', 409);
  }
  return stillWorking();
}

/**
 * Asks the bot to change a giveaway.
 *
 * @param {string} guildId - Discord guild (server) ID
 * @param {string} id - Giveaway ID from the body
 * @param {string} action - 'end', 'cancel' or 'reroll'
 * @param {string|null} [userId] - The winner to replace
 */
async function askBot(guildId, id, action, userId = null) {
  const filter = giveawayFilter(guildId, id);
  const wanted = {
    ...filter,
    status: action === 'reroll' ? 'ended' : 'active',
    ...(userId && { winnerIds: userId }),
  };
  const isStored = await sendRequest(Giveaway, wanted, { action, userId }, jobFor(guildId, id));
  if (!isStored) throw await explainRefusal(filter, action, userId);
}

const ACTIONS = {
  async start({ token, guildId, body }) {
    const fields = await checkStart(token, guildId, body.giveaway);
    const giveaway = await Giveaway.create({
      ...fields,
      guildId,
      request: createRequest({ action: 'start' }),
      deleteAt: new Date(fields.endsAt.getTime() + KEEP_AFTER_END),
    });
    try {
      // Counts after adding it, so two starts at the same moment can't both pass the limit
      if ((await Giveaway.countDocuments({ guildId, status: { $in: OPEN } })) > MAX_OPEN) {
        throw new UserError('This server already has 10 active giveaways. End one first.');
      }
      await wakeBot(jobFor(guildId, giveaway.id));
    } catch (error) {
      await Giveaway.deleteOne({ _id: giveaway.id, status: 'starting' });
      throw error;
    }
  },

  end: ({ guildId, body }) => askBot(guildId, body.id, 'end'),

  cancel: ({ guildId, body }) => askBot(guildId, body.id, 'cancel'),

  async reroll({ guildId, body: { id, userId = null } }) {
    if (userId !== null && !isId(userId)) throw notAWinner();
    await askBot(guildId, id, 'reroll', userId);
  },
};

const MAX_LOOKUPS = 10;
const MAX_NAMES = 1000;
const NAME_LIFETIME = 5 * MINUTE;
const names = new Map();

/**
 * Gets the names of members, from memory where possible because the page asks again every few seconds.
 * shortcut: one request looks up 10 new names and leaves the others out, because Discord allows five
 * lookups a second. Store the names with the winners if that is not enough.
 *
 * @returns {Promise<{nameOf: Function, hasMore: boolean}>} hasMore is false if no lookup worked, so
 *   the page doesn't keep asking while Discord is down
 */
async function getNames(guildId, userIds) {
  if (names.size > MAX_NAMES) names.clear();
  const keyOf = userId => `${guildId}/${userId}`;
  const isKnown = userId => names.get(keyOf(userId))?.until > Date.now();
  const unknown = [...new Set(userIds)].filter(userId => !isKnown(userId));
  await Promise.all(
    unknown.slice(0, MAX_LOOKUPS).map(async userId => {
      try {
        const member = await getMember(guildId, userId);
        names.set(keyOf(userId), { name: member?.name ?? null, until: Date.now() + NAME_LIFETIME });
      } catch (error) {
        console.error('Error looking up a winner:', error);
      }
    })
  );
  const left = unknown.filter(userId => !isKnown(userId)).length;
  return {
    nameOf: userId => names.get(keyOf(userId))?.name ?? null,
    hasMore: left > 0 && left < unknown.length,
  };
}

async function countEntries(giveaways) {
  const counts = await GiveawayEntry.aggregate([
    { $match: { giveawayId: { $in: giveaways.map(({ _id }) => _id) } } },
    { $group: { _id: '$giveawayId', count: { $sum: 1 } } },
  ]);
  return new Map(counts.map(({ _id, count }) => [String(_id), count]));
}

/**
 * GET /api/guilds/:guildId/giveaways lists the giveaways that start or run by end time, and then the
 * last 25 that finished, newest first.
 * Environment Variables: BOT_TOKEN
 *
 * Response: { giveaways, hasMoreNames }. hasMoreNames tells the page to ask again, because one
 * request looks up only some of the names. A giveaway is { id, prize, description, channelId, messageId, hostId,
 * winnerCount, requiredRoleId, minAccountDays, minServerDays, endsAt, endedAt, status, entryCount,
 * winners: [{ id, name }], pendingAction, isLate, problem }
 * - status is 'starting', 'active', 'ended', 'cancelled' or 'failed'
 * - pendingAction is what the bot still has to do: 'start', 'end', 'cancel', 'reroll' or null
 * - isLate is true if the bot did not do that in time. Another request may replace it
 * - problem says why the last request was not done, or is null
 * - the name of a winner is null when Discord does not return them
 */
export async function listGiveaways(req, { guildId }) {
  const [open, finished] = await Promise.all([
    Giveaway.find({ guildId, status: { $in: OPEN } })
      .sort({ endsAt: 1 })
      .lean(),
    Giveaway.aggregate([
      { $match: { guildId, status: { $nin: OPEN } } },
      // A giveaway that failed to start never ended
      { $set: { finishedAt: { $ifNull: ['$endedAt', '$createdAt'] } } },
      { $sort: { finishedAt: -1 } },
      { $limit: MAX_FINISHED },
    ]),
  ]);
  const giveaways = [...open, ...finished];
  const [counts, { nameOf, hasMore }] = await Promise.all([
    countEntries(giveaways),
    getNames(
      guildId,
      giveaways.flatMap(({ winnerIds }) => winnerIds)
    ),
  ]);

  const toResponse = giveaway => ({
    id: String(giveaway._id),
    prize: giveaway.prize,
    description: giveaway.description,
    channelId: giveaway.channelId,
    messageId: giveaway.messageId,
    hostId: giveaway.hostId,
    winnerCount: giveaway.winnerCount,
    requiredRoleId: giveaway.requiredRoleId,
    minAccountDays: giveaway.minAccountDays,
    minServerDays: giveaway.minServerDays,
    endsAt: giveaway.endsAt,
    endedAt: giveaway.endedAt,
    status: giveaway.status,
    entryCount: counts.get(String(giveaway._id)) ?? 0,
    winners: giveaway.winnerIds.map(id => ({ id, name: nameOf(id) })),
    ...describeRequest(giveaway),
  });
  return { giveaways: giveaways.map(toResponse), hasMoreNames: hasMore };
}

/**
 * POST /api/guilds/:guildId/giveaways asks the bot to start or change a giveaway. The bot does it
 * within seconds, and the list shows it as pendingAction until then.
 * Environment Variables: BOT_TOKEN
 *
 * Body, by action. All of them return { success: true }
 * - { action: 'start', giveaway }. The giveaway has the fields from prize to minServerDays except
 *   messageId and hostId, and durationMinutes, from 1 to 86400
 * - { action: 'end', id } picks winners now
 * - { action: 'cancel', id } ends it without winners
 * - { action: 'reroll', id, userId? } replaces one winner, or all of them
 *
 * Error Responses: 400 a value that is not allowed, or 10 giveaways are open, 404 giveaway not found,
 * 409 wrong state or still working on the last request, 502 Discord did not answer
 */
export async function changeGiveaway(req, { token, guildId }) {
  const body = req.body ?? {};

  if (typeof body.action !== 'string' || !Object.hasOwn(ACTIONS, body.action)) {
    throw new UserError('Unknown action');
  }

  await ACTIONS[body.action]({ token, guildId, body });
  return { success: true };
}
