/**
 * Checks role menus with the same rules as the bot's /rolemenu command, and keeps their posts up to date.
 * @module api/_lib/roleMenu
 */

import { getGuildRoles } from './autorole.js';
import { logDiscordAPICall, logDiscordAPIResponse } from './discord.js';

const MAX_ROLES = 25;
const CUSTOM_EMOJI = /^<(a?):(\w{2,32}):(\d{17,20})>$/;
const STANDARD_EMOJI = /^\p{RGI_Emoji}$/v;

const UNKNOWN_CHANNEL = 10003;
const UNKNOWN_MESSAGE = 10008;
const MISSING_ACCESS = 50001;
const MISSING_PERMISSIONS = 50013;
const INVALID_FORM = 50035;

export const LIMIT_REACHED = "You've reached the limit of 25.";
const BAD_EMOJI = "I can't use that emoji. Pick a standard one or one from this server.";

/** A problem to show to the admin, with the HTTP status to send. */
export class RoleMenuError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function toDiscordEmoji(emoji) {
  const [, animated, name, id] = emoji.match(CUSTOM_EMOJI) ?? [];
  return id ? { id, name, animated: animated === 'a' } : { name: emoji };
}

/**
 * Draws the Discord message of a menu. The bot's utils/roleMenu.js must draw the same message:
 * test/fixtures/roleMenuMessages.json is identical in both repos.
 *
 * @param {Object} menu - A role menu
 * @returns {{embeds: Object[], components: Object[]}} The message, as Discord's API expects it
 */
export function renderMenu({ id, title, description, style, mode, roles }) {
  const embeds = [{ title, ...(description && { description }), color: 0x5865f2 }];
  if (roles.length === 0) return { embeds, components: [] };

  const withEmoji = ({ emoji }) => emoji && { emoji: toDiscordEmoji(emoji) };
  if (style === 'dropdown') {
    const dropdown = {
      type: 3,
      custom_id: `rolemenu:${id}`,
      placeholder: `Pick ${mode === 'one' ? 'a role' : 'roles'} to add or remove`,
      min_values: 1,
      max_values: mode === 'one' ? 1 : roles.length,
      options: roles.map(role => ({ label: role.label, value: role.roleId, ...withEmoji(role) })),
    };
    return { embeds, components: [{ type: 1, components: [dropdown] }] };
  }

  const buttons = roles.map(role => ({
    type: 2,
    style: 2,
    label: role.label,
    custom_id: `rolemenu:${id}:${role.roleId}`,
    ...withEmoji(role),
  }));
  const rows = [];
  while (buttons.length > 0) rows.push({ type: 1, components: buttons.splice(0, 5) });
  return { embeds, components: rows };
}

const isMenuRole = role =>
  typeof role?.roleId === 'string' &&
  typeof role.label === 'string' &&
  (role.emoji === null || typeof role.emoji === 'string');

function canUseEmoji(emoji, emojiIds) {
  const customId = emoji.match(CUSTOM_EMOJI)?.[3];
  if (customId) return emojiIds.includes(customId);
  // Some keyboards leave out U+FE0F, which asks for the colored version
  return STANDARD_EMOJI.test(emoji) || STANDARD_EMOJI.test(`${emoji}\uFE0F`);
}

async function loadGuild(token, guildId) {
  try {
    return await getGuildRoles(token, guildId);
  } catch (error) {
    console.error('Error checking the roles of a menu:', error);
    throw new RoleMenuError('Could not check the roles with Discord. Try again later.', 502);
  }
}

/**
 * Refuses to open a menu to more members when it has a role that the admin can't pick. Otherwise
 * they could open a menu that a higher admin made, and click it to get a higher role.
 */
function checkCanOpen(menuRoles, guildRoles) {
  const tooHigh = guildRoles.filter(role => !role.userCanPick).map(({ id }) => id);
  if (menuRoles.some(({ roleId }) => tooHigh.includes(roleId))) {
    throw new RoleMenuError(
      "This menu has a role that isn't below your own highest role, so you can't change who can use it."
    );
  }
}

/**
 * Prepares a stored menu for posting: takes out deleted roles, and checks that the admin may post it.
 *
 * @param {string} token - Discord OAuth access token
 * @param {Object} menu - RoleMenu document. Changed, but not saved
 * @throws {RoleMenuError} When the admin may not post it
 */
export async function checkBeforePosting(token, menu) {
  const { roles } = await loadGuild(token, menu.guildId);
  menu.roles = menu.roles.filter(({ roleId }) => roles.some(({ id }) => id === roleId));
  checkCanOpen(menu.roles, roles);
}

/**
 * Checks a menu before it is saved. Roles and emoji that are already stored are not checked again,
 * so a role that was deleted or that a higher admin added never blocks a save.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} menu - The fields sent by the dashboard
 * @param {Object} [stored] - The menu as it is stored now, when it exists
 * @returns {Promise<{userId: string, fields: Object}>} The user's ID and the fields to save, without deleted roles
 * @throws {RoleMenuError} When the menu is not allowed
 */
export async function checkMenu(token, guildId, menu, stored) {
  const { title, description, style, mode, requiredRoleId, roles } = menu ?? {};
  if (
    typeof title !== 'string' ||
    typeof description !== 'string' ||
    !['buttons', 'dropdown'].includes(style) ||
    !['several', 'one'].includes(mode) ||
    (requiredRoleId !== null && typeof requiredRoleId !== 'string') ||
    !Array.isArray(roles) ||
    !roles.every(isMenuRole)
  ) {
    throw new RoleMenuError('The role menu is not valid.');
  }
  if (!title.trim()) throw new RoleMenuError('Give the menu a title.');
  if (title.trim().length > 100) {
    throw new RoleMenuError('The title can be up to 100 characters.');
  }
  if (description.length > 2000) {
    throw new RoleMenuError('The description can be up to 2,000 characters.');
  }
  if (roles.length > MAX_ROLES) throw new RoleMenuError(LIMIT_REACHED);
  if (new Set(roles.map(({ roleId }) => roleId)).size < roles.length) {
    throw new RoleMenuError('A role can be in the menu only once.');
  }
  if (roles.some(({ label }) => label.trim().length > 80)) {
    throw new RoleMenuError('A label can be up to 80 characters.');
  }

  const guild = await loadGuild(token, guildId);
  const findRole = id => guild.roles.find(role => role.id === id);
  const findStored = id => stored?.roles.find(({ roleId }) => roleId === id);

  const added = roles.map(({ roleId }) => roleId).filter(id => !findStored(id));
  if (
    added.some(id => id !== guildId && !findRole(id)) ||
    (requiredRoleId !== null &&
      requiredRoleId !== stored?.requiredRoleId &&
      !findRole(requiredRoleId))
  ) {
    throw new RoleMenuError('That role no longer exists.');
  }
  // @everyone has the guild's ID and is not in the list
  if (added.some(id => !findRole(id)?.botCanGive)) {
    throw new RoleMenuError("I can't give out that role. Move my role above it, or pick another.");
  }
  if (added.some(id => !findRole(id).userCanPick)) {
    throw new RoleMenuError('You can only pick roles below your own highest role.');
  }
  if (stored && requiredRoleId !== stored.requiredRoleId) checkCanOpen(roles, guild.roles);
  if (
    roles.some(
      ({ roleId, emoji }) =>
        emoji !== null &&
        emoji !== findStored(roleId)?.emoji &&
        !canUseEmoji(emoji, guild.emojiIds)
    )
  ) {
    throw new RoleMenuError(BAD_EMOJI);
  }

  return {
    userId: guild.userId,
    fields: {
      title: title.trim(),
      description,
      style,
      mode,
      requiredRoleId,
      roles: roles
        .filter(({ roleId }) => findRole(roleId))
        .map(({ roleId, label, emoji }) => ({
          roleId,
          label: label.trim() || findRole(roleId).name.slice(0, 80),
          emoji,
        })),
    },
  };
}

async function callDiscord(method, path, body) {
  logDiscordAPICall(path, method);
  const response = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: {
      Authorization: `Bot ${process.env.BOT_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
  });
  logDiscordAPIResponse(path, response.status, response.headers);
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`Discord answered ${response.status} for ${method} ${path}`);
    throw Object.assign(error, { code: data.code });
  }
  return data;
}

const toMessage = menu => ({ ...renderMenu(menu), allowed_mentions: { parse: [] } });

const cannotPost = channel =>
  new RoleMenuError(`I can't post in ${channel}. Check my permissions there.`);

function explain(error, channel) {
  if ([UNKNOWN_CHANNEL, MISSING_ACCESS, MISSING_PERMISSIONS].includes(error.code)) {
    return cannotPost(channel);
  }
  if (error.code === INVALID_FORM) return new RoleMenuError(BAD_EMOJI);
  console.error('Error posting a role menu:', error);
  return new RoleMenuError('Discord did not accept the post. Try again later.', 502);
}

/**
 * Deletes a post. A failure is only logged, because a click on an old post never gives out a role
 * that is not in a saved menu.
 *
 * @param {string} channelId - Discord channel ID
 * @param {string} messageId - Discord message ID
 */
export async function deletePost(channelId, messageId) {
  try {
    await callDiscord('DELETE', `/channels/${channelId}/messages/${messageId}`);
  } catch (error) {
    console.error('Error deleting the post of a role menu:', error);
  }
}

/**
 * Posts a menu, or moves it when it is already posted. The old post goes last, so a failure
 * never leaves the menu without a post.
 *
 * @param {Object} menu - RoleMenu document
 * @param {string} channelId - Text channel of the same guild
 * @throws {RoleMenuError} When the menu can't be posted there
 */
export async function publish(menu, channelId) {
  if (menu.roles.length === 0) {
    throw new RoleMenuError('Add at least one role before posting this menu.');
  }
  let channelName = 'that channel';
  if (typeof channelId !== 'string' || !/^\d{1,20}$/.test(channelId)) throw cannotPost(channelName);

  let message;
  try {
    const channel = await callDiscord('GET', `/channels/${channelId}`);
    if (channel.guild_id !== menu.guildId) throw cannotPost(channelName);
    channelName = `#${channel.name}`;
    if (channel.type !== 0) throw cannotPost(channelName);
    message = await callDiscord('POST', `/channels/${channelId}/messages`, toMessage(menu));
  } catch (error) {
    throw error instanceof RoleMenuError ? error : explain(error, channelName);
  }
  // Without Embed Links, Discord accepts the message but drops the embed
  if (!message.embeds?.length) {
    await deletePost(channelId, message.id);
    throw cannotPost(channelName);
  }

  const old = { channelId: menu.channelId, messageId: menu.messageId };
  menu.set({ channelId, messageId: message.id });
  try {
    await menu.save();
  } catch (error) {
    await deletePost(channelId, message.id);
    throw error;
  }
  if (old.messageId) await deletePost(old.channelId, old.messageId);
}

/**
 * Updates the post of a saved menu. A post that was deleted by hand marks the menu as not posted.
 *
 * @param {Object} menu - RoleMenu document
 * @returns {Promise<string|undefined>} A warning when the post still shows the older version
 */
export async function syncPost(menu) {
  if (!menu.messageId) return;
  try {
    const path = `/channels/${menu.channelId}/messages/${menu.messageId}`;
    await callDiscord('PATCH', path, toMessage(menu));
  } catch (error) {
    if (error.code === UNKNOWN_MESSAGE || error.code === UNKNOWN_CHANNEL) {
      menu.set({ channelId: null, messageId: null });
      await menu.save();
      return;
    }
    return `The menu is saved, but its post did not change. ${explain(error, 'that channel').message}`;
  }
}
