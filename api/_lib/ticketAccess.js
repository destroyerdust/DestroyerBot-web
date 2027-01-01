/**
 * Decides who may see which tickets. Ticket staff usually can't manage the server, so their roles in
 * Discord count, and the server checks them for every request.
 * @module api/_lib/ticketAccess
 */

import { createHash } from 'node:crypto';
import { getFromDiscord } from './autorole.js';
import { callDiscord, getMember } from './discord.js';
import { loadGuildSettings } from './guildSettings.js';
import { UserError } from './userError.js';

const MANAGE_GUILD_OR_ADMINISTRATOR = 0x20n | 0x8n;
const MISSING_ACCESS = 50001;
const UNKNOWN_GUILD = 10004;

// Someone who loses a role must lose access within a minute
const LIFETIME = 60_000;
const MAX_ANSWERS = 1000;
const answers = new Map();

export const DISCORD_BUSY = 'Discord is busy. Try again in a moment.';

/** Asks Discord, or takes the answer of the last minute. Failures are not remembered. */
async function remember(key, ask) {
  const known = answers.get(key);
  if (known?.until > Date.now()) return known.value;
  const until = Date.now() + LIFETIME;
  const value = await ask();
  if (answers.size >= MAX_ANSWERS) answers.clear();
  answers.set(key, { value, until });
  return value;
}

/** @returns {Promise<string>} The user ID of the bot */
export const getBotId = async () =>
  (await remember('bot', () => callDiscord('GET', '/users/@me'))).id;

/** The user comes from the access token, because the discord_user cookie can be forged. */
const getUser = token =>
  remember(`user ${createHash('sha256').update(token).digest('hex')}`, () =>
    getFromDiscord('/users/@me', `Bearer ${token}`)
  );

const getGuild = guildId =>
  remember(`guild ${guildId}`, async () => {
    const {
      id,
      name,
      icon,
      owner_id: ownerId,
      roles,
    } = await callDiscord('GET', `/guilds/${guildId}`);
    return { id, name, icon, ownerId, roles };
  });

function explain(error) {
  if (error.status === 401) return new UserError('Not authenticated', 401);
  if (error.status === 429) return new UserError(DISCORD_BUSY, 429);
  if ([MISSING_ACCESS, UNKNOWN_GUILD].includes(error.code)) return noGuild();
  console.error('Error checking ticket access:', error);
  return new UserError('Could not check your roles with Discord. Try again later.', 502);
}

const noGuild = () => new UserError('Guild not found or no access', 404);

/**
 * Access rule for the ticket inbox. Managers see every ticket, and staff only the types that one of
 * their roles answers.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @returns {Promise<{guild: {id: string, name: string, icon: string|null, ownerId: string, roles: Object[]}, me: {id: string, name: string}, canManage: boolean, types: Object[]}>}
 *   `types` are the ticket types that the user may see
 * @throws {UserError} When the user is not in the server or not staff
 */
export async function ticketStaff(token, guildId) {
  let user;
  let guild;
  let member;
  try {
    user = await getUser(token);
    [guild, member] = await Promise.all([
      getGuild(guildId),
      remember(`member ${guildId} ${user.id}`, () => getMember(guildId, user.id)),
    ]);
  } catch (error) {
    throw explain(error);
  }
  if (!member) throw noGuild();

  const canManage =
    guild.ownerId === user.id ||
    guild.roles
      // Everyone has the @everyone role, which has the guild's ID
      .filter(({ id }) => id === guildId || member.roleIds.includes(id))
      .some(({ permissions }) => (BigInt(permissions) & MANAGE_GUILD_OR_ADMINISTRATOR) !== 0n);
  const { types } = (await loadGuildSettings(guildId)).tickets;
  const visible = types.filter(
    ({ staffRoleIds }) => canManage || staffRoleIds.some(id => member.roleIds.includes(id))
  );
  if (!canManage && visible.length === 0) throw new UserError('Insufficient permissions', 403);

  return { guild, me: { id: user.id, name: member.name }, canManage, types: visible };
}

/** Filter for the tickets that a user may see. Goes into every query, so a guessed ID finds nothing. */
export const visibleTickets = (guildId, { canManage, types }) => ({
  guildId,
  ...(!canManage && { typeId: { $in: types.map(({ id }) => id) } }),
});
