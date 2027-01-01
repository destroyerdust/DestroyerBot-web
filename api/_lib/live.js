/**
 * Checks live alert settings with the same rules as the bot's /live command.
 * @module api/_lib/live
 */

import { PLATFORM_LABELS, parseStreamer } from '../../src/utils/streamerNames.js';
import { getGuildRoles } from './autorole.js';
import { hasChannel } from './birthday.js';
import { loadGuildSettings } from './guildSettings.js';
import { isId, isObject } from './leveling.js';
import { UserError } from './userError.js';

const MAX_STREAMERS = 25;
const NOT_VALID = 'The live alert settings are not valid.';

const requireValid = isValid => {
  if (!isValid) throw new UserError(NOT_VALID);
};
const isIdOrNull = value => value === null || isId(value);

function checkMessage(message) {
  requireValid(typeof message === 'string');
  if (!message.trim()) throw new UserError("The message can't be empty.");
  if (message.trim().length > 1000) {
    throw new UserError('The alert message can be up to 1,000 characters.');
  }
}

/** Checks one streamer, and returns what to store for it. */
function readStreamer(streamer) {
  requireValid(isObject(streamer));
  const { platform, name, channelId = null, message = null, roleId = null } = streamer;
  requireValid(typeof platform === 'string' && Object.hasOwn(PLATFORM_LABELS, platform));
  requireValid(typeof name === 'string' && isIdOrNull(channelId) && isIdOrNull(roleId));
  if (message !== null) checkMessage(message);

  const storedName = parseStreamer(platform, name);
  if (!storedName) {
    throw new UserError(
      `I couldn't find ${name} on ${PLATFORM_LABELS[platform]}. Check the spelling or paste the link.`
    );
  }
  return { platform, name: storedName, channelId, message, roleId };
}

function readStreamers(list) {
  requireValid(Array.isArray(list));
  if (list.length > MAX_STREAMERS) {
    throw new UserError('This server already follows 25 streamers. Remove one first.');
  }
  const streamers = list.map(readStreamer);
  const followed = new Set();
  for (const { platform, name } of streamers) {
    const key = `${platform}/${name}`;
    if (followed.has(key)) {
      throw new UserError(`You already follow ${name} on ${PLATFORM_LABELS[platform]}.`);
    }
    followed.add(key);
  }
  return streamers;
}

async function checkRolesExist(token, guildId, roleIds) {
  if (roleIds.length === 0) return;
  let roles;
  try {
    ({ roles } = await getGuildRoles(token, guildId));
  } catch (error) {
    console.error('Error checking new roles:', error);
    throw new UserError('Could not check the new roles with Discord. Try again later.', 502);
  }
  if (!roleIds.every(roleId => roles.some(({ id }) => id === roleId))) {
    throw new UserError('That role no longer exists.');
  }
}

/**
 * Checks live alert changes before they are saved. Only fields that were sent are checked, and only
 * channels and roles that are not stored yet, and the default channel when it is needed, are checked
 * with Discord, so stored values never block a save.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} [changes] - The live alert fields sent by the dashboard
 * @returns {Promise<Object|undefined>} The changes to save, with the name of each streamer in the
 *   form that the bot uses
 * @throws {UserError} When a change is not allowed
 */
export async function checkLive(token, guildId, changes) {
  if (changes === undefined) return undefined;
  requireValid(isObject(changes));
  const { enabled = false, channelId = null, message, roleId = null, onEnd = 'edit' } = changes;
  requireValid(typeof enabled === 'boolean' && isIdOrNull(channelId) && isIdOrNull(roleId));
  requireValid(['edit', 'delete'].includes(onEnd));
  if (message !== undefined) checkMessage(message);
  const checked = { ...changes };
  if (changes.streamers !== undefined) checked.streamers = readStreamers(changes.streamers);

  const { live: current } = await loadGuildSettings(guildId);
  const next = { ...current, ...checked };
  const stored = [current, ...current.streamers];
  const chosen = [next, ...next.streamers];
  const added = key =>
    [...new Set(chosen.map(entry => entry[key]))].filter(
      id => id && !stored.some(entry => entry[key] === id)
    );

  const needsChannel =
    next.enabled && (changes.enabled !== undefined || changes.channelId !== undefined);
  if (needsChannel && !(next.channelId && (await hasChannel(guildId, next.channelId)))) {
    throw new UserError('Pick a channel before turning this on.');
  }
  const exist = await Promise.all(added('channelId').map(id => hasChannel(guildId, id)));
  if (exist.includes(false)) throw new UserError('That channel no longer exists.');
  await checkRolesExist(token, guildId, added('roleId'));
  return checked;
}
