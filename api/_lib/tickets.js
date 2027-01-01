/**
 * Checks ticket settings with the same rules as the bot's /ticket-settings command.
 * @module api/_lib/tickets
 */

import { randomBytes } from 'node:crypto';
import { hasChannel } from './birthday.js';
import { loadGuildSettings } from './guildSettings.js';
import { isId, isObject, isWholeNumber } from './leveling.js';
import { BAD_EMOJI, canUseEmoji, loadGuild } from './roleMenu.js';
import { UserError } from './userError.js';

const MAX_TYPES = 10;
const MAX_STAFF_ROLES = 10;
const NOT_VALID = 'The ticket settings are not valid.';
export const ADD_A_TYPE = 'Add a ticket type first.';

const requireValid = (isValid, problem = NOT_VALID) => {
  if (!isValid) throw new UserError(problem);
};
const isIdOrNull = value => value === null || isId(value);

/** Checks a text, and returns it without spaces around it. */
function readText(text, max, problem) {
  requireValid(typeof text === 'string');
  requireValid(text.trim().length <= max, problem);
  return text.trim();
}

/** Checks one type, and returns what to store for it. */
function readType(type, storedTypes) {
  requireValid(isObject(type));
  const { id, description = '', emoji = null, staffRoleIds } = type;
  const stored = storedTypes.find(other => other.id === id);
  // An ID from nowhere could take over the tickets of a removed type
  requireValid(id === undefined || stored);
  requireValid(emoji === null || typeof emoji === 'string');
  requireValid(Array.isArray(staffRoleIds) && staffRoleIds.every(isId));

  const name = readText(type.name, 80, 'The name can be up to 80 characters.');
  requireValid(name, "The name can't be empty.");
  const roleIds = [...new Set(staffRoleIds)];
  requireValid(stored || roleIds.length > 0, 'Pick a staff role for each new ticket type.');
  requireValid(
    roleIds.length <= MAX_STAFF_ROLES,
    'A type can have up to 10 staff roles. Remove one first.'
  );
  return {
    id: id ?? randomBytes(6).toString('hex'),
    name,
    description: readText(
      description,
      100,
      'The description of a type can be up to 100 characters.'
    ),
    emoji: emoji?.trim() || null,
    staffRoleIds: roleIds,
  };
}

function readTypes(types, storedTypes) {
  requireValid(Array.isArray(types));
  requireValid(
    types.length <= MAX_TYPES,
    'You can have up to 10 ticket types. Remove one first.'
  );
  const checked = types.map(type => readType(type, storedTypes));
  requireValid(new Set(checked.map(({ id }) => id)).size === checked.length);
  return checked;
}

async function checkWithDiscord(token, guildId, types, storedTypes) {
  const findStored = id => storedTypes.find(type => type.id === id);
  const addedRoleIds = types.flatMap(({ id, staffRoleIds }) =>
    staffRoleIds.filter(roleId => !findStored(id)?.staffRoleIds.includes(roleId))
  );
  const addedEmoji = types
    .filter(({ id, emoji }) => emoji !== null && emoji !== findStored(id)?.emoji)
    .map(({ emoji }) => emoji);
  requireValid(!addedRoleIds.includes(guildId), "The staff role can't be @everyone.");
  if (addedRoleIds.length === 0 && addedEmoji.length === 0) return;

  const { roles, emojiIds } = await loadGuild(token, guildId);
  requireValid(
    addedRoleIds.every(roleId => roles.some(({ id }) => id === roleId)),
    'That role no longer exists.'
  );
  requireValid(
    addedEmoji.every(emoji => canUseEmoji(emoji, emojiIds)),
    BAD_EMOJI
  );
}

/**
 * Checks ticket changes before they are saved. Only fields that were sent are checked, and only
 * channels, roles and emoji that are not stored yet are checked with Discord, so stored values never
 * block a save.
 *
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} [changes] - The ticket fields sent by the dashboard. With `types` also
 *   `savedTypes`, the ones that the page loaded
 * @returns {Promise<Object|undefined>} The changes to save. New types have an ID
 * @throws {UserError} When a change is not allowed
 */
export async function checkTickets(token, guildId, changes) {
  if (changes === undefined) return undefined;
  requireValid(isObject(changes));
  const { panelChannelId = null, transcriptChannelId = null } = changes;
  const { maxOpenPerMember = 1, autoCloseDays = 0 } = changes;
  requireValid(isIdOrNull(panelChannelId) && isIdOrNull(transcriptChannelId));
  requireValid(
    isWholeNumber(maxOpenPerMember, 1, 5),
    'Members can have from 1 to 5 open tickets.'
  );
  requireValid(
    isWholeNumber(autoCloseDays, 0, 30),
    'The days before a ticket closes must be a whole number from 0 to 30.'
  );
  const checked = { ...changes };
  if (changes.panelTitle !== undefined) {
    checked.panelTitle = readText(
      changes.panelTitle,
      100,
      'The title can be up to 100 characters.'
    );
    requireValid(checked.panelTitle, "The title can't be empty.");
  }
  if (changes.panelDescription !== undefined) {
    checked.panelDescription = readText(
      changes.panelDescription,
      2000,
      'The description can be up to 2,000 characters.'
    );
  }

  const { tickets: current } = await loadGuildSettings(guildId);
  if (changes.types !== undefined) {
    checked.types = readTypes(changes.types, current.types);
    // A page that loaded before a staff role was removed in Discord would bring that role back.
    // shortcut: a change in the moment between this and the save is still lost. Put the types in
    // the filter of the save if that ever matters
    if (JSON.stringify(changes.savedTypes) !== JSON.stringify(current.types)) {
      throw new UserError('Someone else changed the ticket types. Reload the page.', 409);
    }
    await checkWithDiscord(token, guildId, checked.types, current.types);
  }

  const isNew = id => id !== null && ![current.panelChannelId, current.transcriptChannelId].includes(id);
  const added = [...new Set([panelChannelId, transcriptChannelId])].filter(isNew);
  if (panelChannelId !== null) {
    requireValid((checked.types ?? current.types).length > 0, ADD_A_TYPE);
  }
  const exist = await Promise.all(added.map(id => hasChannel(guildId, id)));
  requireValid(!exist.includes(false), 'That channel no longer exists.');
  return checked;
}
