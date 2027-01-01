/**
 * Checks autorole changes with the same rules as the bot's /autorole command.
 * @module api/_lib/autorole
 */

import { logDiscordAPICall, logDiscordAPIResponse, retryWhenLimited } from './discord.js';
import { loadGuildSettings } from './guildSettings.js';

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

/**
 * Checks roles that the bot will give out, before they are saved.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {string[]} added - IDs of the newly added roles. Discord is not asked when there are none
 * @returns {Promise<{status: number, error: string}|null>} The error response to send, or null
 */
export async function checkAddedRoles(token, guildId, added) {
  if (added.length === 0) return null;
  const refuse = error => ({ status: 400, error });

  let roles;
  try {
    ({ roles } = await getGuildRoles(token, guildId));
  } catch (error) {
    console.error('Error checking new roles:', error);
    return { status: 502, error: 'Could not check the new roles with Discord. Try again later.' };
  }
  const addedRoles = added.map(id => roles.find(role => role.id === id));
  if (addedRoles.some(role => !role?.botCanGive)) {
    return refuse("I can't give out that role. Move my role above it, or pick another.");
  }
  if (addedRoles.some(role => !role.userCanPick)) {
    return refuse('You can only pick roles below your own highest role.');
  }
  return null;
}

/**
 * Checks autorole changes before they are saved. Only newly added roles are checked with Discord,
 * so a role that is already set never blocks saving the rest of the page.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} [changes] - The autorole fields sent by the dashboard
 * @returns {Promise<{status: number, error: string}|null>} The error response to send, or null
 */
export async function checkAutorole(token, guildId, changes) {
  if (!changes) return null;
  const { autorole: current } = await loadGuildSettings(guildId);
  const next = { ...current, ...changes };
  const roleLists = [next.roleIds, next.botRoleIds];
  const refuse = error => ({ status: 400, error });

  if (
    typeof next.enabled !== 'boolean' ||
    typeof next.restoreEnabled !== 'boolean' ||
    !roleLists.every(Array.isArray)
  ) {
    return refuse('The autorole settings are not valid.');
  }
  if (
    !Number.isInteger(next.delayMinutes) ||
    next.delayMinutes < 0 ||
    next.delayMinutes > MAX_DELAY_MINUTES
  ) {
    return refuse('The autorole delay must be a whole number of minutes from 0 to 10,080.');
  }
  if (roleLists.some(roleIds => new Set(roleIds).size > MAX_ROLES)) {
    return refuse('You can have up to 5 roles here. Remove one first.');
  }
  if (next.enabled && !current.enabled && roleLists.flat().length === 0) {
    return refuse('Add a role before turning this on.');
  }

  return checkAddedRoles(token, guildId, [
    ...next.roleIds.filter(id => !current.roleIds.includes(id)),
    ...next.botRoleIds.filter(id => !current.botRoleIds.includes(id)),
  ]);
}
