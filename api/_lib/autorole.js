/**
 * Checks autorole changes with the same rules as the bot's /autorole command.
 * @module api/_lib/autorole
 */

import { logDiscordAPICall, logDiscordAPIResponse, retryWhenLimited } from './discord.js';
import { UserError } from './userError.js';

const MAX_ROLES = 5;
const MAX_DELAY_MINUTES = 7 * 24 * 60;
const MANAGE_ROLES_OR_ADMINISTRATOR = 0x10000000n | 0x8n;

/** Asks Discord as the user or as the bot. Errors have the HTTP `status`. */
export const getFromDiscord = (path, authorization) =>
  retryWhenLimited(async () => {
    logDiscordAPICall(path);
    const response = await fetch(`https://discord.com/api/v10${path}`, {
      headers: { Authorization: authorization },
    });
    logDiscordAPIResponse(path, response.status, response.headers);
    if (response.ok) return response.json();
    const { retry_after: retryAfter } = await response.json().catch(() => ({}));
    const error = new Error(`Discord answered ${response.status} for ${path}`);
    throw Object.assign(error, { status: response.status, retryAfter });
  });

/** Discord puts the role with the lower ID first when two positions are equal. */
function isAbove(a, b) {
  return a.position === b.position ? BigInt(a.id) < BigInt(b.id) : a.position > b.position;
}

/**
 * Lists a guild's roles, highest first, without @everyone. Never cached, because saving relies on it.
 * The user comes from the access token, because the discord_user cookie can be forged.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID the user can manage
 * @returns {Promise<{roles: Array<{id: string, name: string, botCanGive: boolean, userCanPick: boolean}>, botCanManageRoles: boolean, userId: string, emojiIds: string[]}>}
 * @throws {Error} When Discord does not answer, for example because the bot is not in the guild
 */
export async function getGuildRoles(token, guildId) {
  const botAuth = `Bot ${process.env.BOT_TOKEN}`;
  const [user, bot, guild] = await Promise.all([
    getFromDiscord('/users/@me', `Bearer ${token}`),
    getFromDiscord('/users/@me', botAuth),
    getFromDiscord(`/guilds/${guildId}`, botAuth),
  ]);
  const [userRoles, botRoles] = await Promise.all(
    [user, bot].map(async ({ id }) => {
      const member = await getFromDiscord(`/guilds/${guildId}/members/${id}`, botAuth);
      // Everyone has the @everyone role, which has the guild's ID
      return guild.roles.filter(role => role.id === guildId || member.roles.includes(role.id));
    })
  );
  const highest = roles => roles.reduce((top, role) => (isAbove(role, top) ? role : top));
  const userTop = highest(userRoles);
  const botTop = highest(botRoles);

  return {
    roles: guild.roles
      .filter(role => role.id !== guildId)
      .sort((a, b) => (isAbove(a, b) ? -1 : 1))
      .map(role => ({
        id: role.id,
        name: role.name,
        botCanGive: !role.managed && isAbove(botTop, role),
        userCanPick: guild.owner_id === user.id || isAbove(userTop, role),
      })),
    botCanManageRoles: botRoles.some(
      role => (BigInt(role.permissions) & MANAGE_ROLES_OR_ADMINISTRATOR) !== 0n
    ),
    userId: user.id,
    emojiIds: (guild.emojis ?? []).map(emoji => emoji.id),
  };
}

/** Lists the roles of a server, or throws a UserError when Discord does not answer. */
export async function loadRolesToCheck(token, guildId) {
  try {
    return (await getGuildRoles(token, guildId)).roles;
  } catch (error) {
    console.error('Error checking new roles:', error);
    throw new UserError('Could not check the new roles with Discord. Try again later.', 502);
  }
}

/**
 * Checks roles that the bot will give out, before they are saved.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {string[]} added - IDs of the newly added roles. Discord is not asked when there are none
 * @throws {UserError} When a role is not allowed, or Discord does not answer
 */
export async function checkAddedRoles(token, guildId, added) {
  if (added.length === 0) return;
  const roles = await loadRolesToCheck(token, guildId);
  const addedRoles = added.map(id => roles.find(role => role.id === id));
  if (addedRoles.some(role => !role?.botCanGive)) {
    throw new UserError("I can't give out that role. Move my role above it, or pick another.");
  }
  if (addedRoles.some(role => !role.userCanPick)) {
    throw new UserError('You can only pick roles below your own highest role.');
  }
}

/**
 * Checks autorole changes before they are saved. Only newly added roles are checked with Discord,
 * so a role that is already set never blocks saving the rest of the page.
 *
 * @param {Object} changes - The autorole fields sent by the dashboard
 * @param {Object} current - The stored autorole settings
 * @param {{token: string, guildId: string}} access
 * @returns {Promise<Object>} The changes to save
 * @throws {UserError} When a change is not allowed
 */
export async function checkAutorole(changes, current, { token, guildId }) {
  const next = { ...current, ...changes };
  const roleLists = [next.roleIds, next.botRoleIds];

  if (
    typeof next.enabled !== 'boolean' ||
    typeof next.restoreEnabled !== 'boolean' ||
    !roleLists.every(Array.isArray)
  ) {
    throw new UserError('The autorole settings are not valid.');
  }
  if (
    !Number.isInteger(next.delayMinutes) ||
    next.delayMinutes < 0 ||
    next.delayMinutes > MAX_DELAY_MINUTES
  ) {
    throw new UserError('The autorole delay must be a whole number of minutes from 0 to 10,080.');
  }
  if (roleLists.some(roleIds => new Set(roleIds).size > MAX_ROLES)) {
    throw new UserError('You can have up to 5 roles here. Remove one first.');
  }
  if (next.enabled && !current.enabled && roleLists.flat().length === 0) {
    throw new UserError('Add a role before turning this on.');
  }

  await checkAddedRoles(token, guildId, [
    ...next.roleIds.filter(id => !current.roleIds.includes(id)),
    ...next.botRoleIds.filter(id => !current.botRoleIds.includes(id)),
  ]);
  return changes;
}
