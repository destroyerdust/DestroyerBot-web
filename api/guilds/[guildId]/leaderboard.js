/**
 * Leaderboard endpoint. One file handles every action, because Vercel's Hobby plan allows 12 functions.
 * @module api/guilds/[guildId]/leaderboard
 */

import { corsMiddleware } from '../../_lib/cors.js';
import { requireAuth } from '../../_lib/auth.js';
import { getManageableGuild, getMember, searchMembers } from '../../_lib/discord.js';
import { connectToDatabase } from '../../_lib/db.js';
import { loadGuildSettings } from '../../_lib/guildSettings.js';
import { isId, isObject, isWholeNumber } from '../../_lib/leveling.js';
import { MAX_LEVEL, MAX_XP, levelOf } from '../../_lib/levels.js';
import { changeXp, getPage, getXp, resetXp } from '../../_lib/memberLevels.js';
import { UserError } from '../../_lib/userError.js';

const MAX_SEARCH_LENGTH = 100;
const LIMITS = { xp: MAX_XP, levels: MAX_LEVEL };

async function askDiscord(request) {
  try {
    return await request;
  } catch (error) {
    console.error('Error asking Discord about members:', error);
    throw new UserError("Discord didn't answer. Try again later.", 502);
  }
}

const toRow = (userId, xp, member) => ({
  userId,
  name: member?.name ?? null,
  username: member?.username ?? null,
  avatarUrl: member?.avatarUrl ?? null,
  xp,
  level: levelOf(xp),
});

async function listPage(guildId, page = '1') {
  if (typeof page !== 'string' || !/^[1-9]\d{0,8}$/.test(page)) {
    throw new UserError('That page is not valid.');
  }
  const { members, ...pages } = await getPage(guildId, Number(page));
  const rows = members.map(async ({ userId, xp, position }) => {
    // Without a name the row is still useful, so one failed lookup doesn't hide everyone
    const member = await getMember(guildId, userId).catch(error => {
      console.error('Error looking up a member:', error);
      return null;
    });
    return { ...toRow(userId, xp, member), position };
  });
  return { ...pages, members: await Promise.all(rows) };
}

async function search(guildId, text) {
  const query = typeof text === 'string' ? text.trim() : '';
  if (!query || query.length > MAX_SEARCH_LENGTH) {
    throw new UserError(`Search for 1 to ${MAX_SEARCH_LENGTH} characters.`);
  }
  const found = await askDiscord(searchMembers(guildId, query));
  const xp = await getXp(
    guildId,
    found.map(({ userId }) => userId)
  );
  return { members: found.map(member => toRow(member.userId, xp.get(member.userId) ?? 0, member)) };
}

function checkChange(change) {
  if (
    !isObject(change) ||
    !['add', 'remove', 'set'].includes(change.operation) ||
    !['xp', 'levels'].includes(change.unit)
  ) {
    throw new UserError('That change is not valid.');
  }
  const { operation, unit, amount } = change;
  const least = operation === 'set' ? 0 : 1;
  if (!isWholeNumber(amount, least, LIMITS[unit])) {
    const most = LIMITS[unit].toLocaleString('en-US');
    throw new UserError(`The amount must be a whole number from ${least} to ${most}.`);
  }
  return { operation, unit, amount };
}

async function findMember(guildId, userId) {
  const member = isId(userId) ? await askDiscord(getMember(guildId, userId)) : null;
  if (!member) throw new UserError("That member isn't in this server.");
  if (member.isBot) throw new UserError("Bots can't earn XP.");
  return member;
}

const toResult = ({ xp, rolesQueued }) => ({
  xp,
  level: levelOf(xp),
  ...(!rolesQueued && { warning: "XP was saved, but the reward roles weren't updated." }),
});

const ACTIONS = {
  async change({ guildId, body, maxLevel }) {
    const change = checkChange(body.change);
    const member = await findMember(guildId, body.userId);
    return toResult(await changeXp(guildId, member, change, maxLevel));
  },

  async reset({ guildId, body }) {
    const { userId } = await findMember(guildId, body.userId);
    return toResult(await resetXp(guildId, userId));
  },
};

/**
 * Lists the members of a guild by XP, and changes their XP and levels.
 *
 * HTTP Methods: GET and POST
 * Authentication: Required (discord_token cookie), with Manage Server or Administrator in the guild
 * Environment Variables: BOT_TOKEN
 *
 * GET response:
 * - ?page=2 returns { page, pages, members }, ten per page. A page past the end is the last one
 * - ?search=ann returns { members }, up to 25 whose username or nickname starts with the text
 *
 * A member is { userId, name, username, avatarUrl, xp, level, position }. Search results have no
 * position. The name, username and avatarUrl are null when Discord does not return the member.
 *
 * POST body, by action. Both return { xp, level, warning? }. `warning` is set when the XP is saved
 * but the bot could not be asked to update the reward roles
 * - { action: 'change', userId, change: { operation, unit, amount } }. The operation is 'add',
 *   'remove' or 'set', and the unit is 'xp' or 'levels'
 * - { action: 'reset', userId } deletes the member's XP
 *
 * Error Responses: 400 a value that is not allowed, a bot or someone who is not in the guild,
 * 401 not authenticated, 403 no permission, 404 guild not found, 405 other methods,
 * 409 leveling is off, 502 Discord did not answer, 503 MongoDB is unavailable
 *
 * @async
 * @param {Object} req - Vercel serverless request object
 * @param {Object} res - Vercel serverless response object
 * @returns {Promise<void>} Sends the JSON response
 */
async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { guildId, page, search: text } = req.query;

  if (!guildId) {
    return res.status(400).json({ error: 'Guild ID is required' });
  }

  try {
    const { token } = requireAuth(req);

    // Goes first, because getManageableGuild hides that the database is down
    await connectToDatabase();

    const { guild, status, error } = await getManageableGuild(token, guildId);

    if (!guild) {
      return res.status(status).json({ error });
    }

    const { leveling } = await loadGuildSettings(guildId);

    if (!leveling.enabled) {
      throw new UserError('Leveling is turned off in this server.', 409);
    }

    if (req.method === 'GET') {
      const result = text === undefined ? listPage(guildId, page) : search(guildId, text);
      return res.status(200).json(await result);
    }

    const body = req.body ?? {};

    if (typeof body.action !== 'string' || !Object.hasOwn(ACTIONS, body.action)) {
      throw new UserError('Unknown action');
    }

    const { maxLevel } = leveling;
    return res.status(200).json(await ACTIONS[body.action]({ guildId, body, maxLevel }));
  } catch (error) {
    if (error.message === 'Not authenticated') {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    if (error instanceof UserError) {
      return res.status(error.status).json({ error: error.message });
    }

    console.error('Error handling the leaderboard:', error);

    // The driver's errors, and Mongoose's own when it can't connect
    if (/^Mongo/.test(error.name)) {
      return res
        .status(503)
        .json({ error: 'Leveling is unavailable right now. Try again later.' });
    }

    return res.status(500).json({ error: 'Internal server error' });
  }
}

export default corsMiddleware(handler);
