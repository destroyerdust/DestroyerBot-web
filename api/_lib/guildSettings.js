/**
 * Reads and writes guild settings in the collection the bot also uses.
 * @module api/_lib/guildSettings
 */

import GuildSettings from '../../models/GuildSettings.js';
import SavedMemberRoles from '../../models/SavedMemberRoles.js';

const EDITABLE_FIELDS = [
  'prefix',
  'filterProfanity',
  'antiSpam',
  'linkFilter',
  'logMembers',
  'logModeration',
  'welcome.enabled',
  'welcome.channelId',
  'welcome.message',
  'logs.channelId',
  'logs.messageCreate',
  'logs.messageDelete',
  'autorole.enabled',
  'autorole.roleIds',
  'autorole.botRoleIds',
  'autorole.delayMinutes',
  'autorole.restoreEnabled',
  'leveling.enabled',
  'leveling.xpMin',
  'leveling.xpMax',
  'leveling.cooldownSeconds',
  'leveling.announceMode',
  'leveling.announceChannelId',
  'leveling.message',
  'leveling.excludedChannelIds',
  'leveling.excludedRoleIds',
  'leveling.rewards',
  'leveling.rewardMode',
  'leveling.maxLevel',
  'birthday.enabled',
  'birthday.channelId',
  'birthday.message',
  'birthday.hour',
  'birthday.timezone',
  'birthday.roleId',
  'birthday.showAge',
  'giveaway.hostRoleIds',
  'giveaway.dmWinners',
  'live.enabled',
  'live.channelId',
  'live.message',
  'live.roleId',
  'live.onEnd',
  'live.streamers',
  'tickets.types',
  'tickets.panelChannelId',
  'tickets.panelTitle',
  'tickets.panelDescription',
  'tickets.transcriptChannelId',
  'tickets.maxOpenPerMember',
  'tickets.autoCloseDays',
];

/**
 * The bot logs whenever a log channel is set, so `logs.enabled` is derived from it and never stored.
 */
function toResponse(doc) {
  const settings = doc.toObject();
  settings.logs.enabled = Boolean(settings.logs.channelId);
  return settings;
}

/**
 * Loads a guild's settings, or the defaults when it has none. Never writes.
 *
 * @param {string} guildId - Discord guild (server) ID
 * @returns {Promise<Object>} Settings, including the derived `logs.enabled`
 */
export async function loadGuildSettings(guildId) {
  const doc = await GuildSettings.findOne({ guildId });
  return toResponse(doc ?? new GuildSettings({ guildId }));
}

/**
 * Saves the editable fields present in `body` one by one, so fields only the bot knows are kept.
 * Autorole changes must pass checkAutorole first, leveling changes checkLeveling, birthday
 * changes checkBirthday, giveaway changes checkGiveaway, live alert changes checkLive and ticket
 * changes checkTickets.
 * Turning restoring off deletes the saved roles.
 * `logs.enabled: false` clears the log channel, which is what stops the bot from logging.
 *
 * @param {string} guildId - Discord guild (server) ID
 * @param {Object} body - Settings as sent by the dashboard
 * @returns {Promise<Object>} The settings after the save
 */
export async function saveGuildSettings(guildId, body) {
  const update = {};
  for (const path of EDITABLE_FIELDS) {
    const value = path.split('.').reduce((part, key) => part?.[key], body);
    if (value !== undefined) update[path] = value;
  }
  if (body?.logs?.enabled === false) update['logs.channelId'] = null;
  for (const path of [
    'autorole.roleIds',
    'autorole.botRoleIds',
    'leveling.excludedChannelIds',
    'leveling.excludedRoleIds',
    'giveaway.hostRoleIds',
  ]) {
    if (update[path]) update[path] = [...new Set(update[path])];
  }

  const doc = await GuildSettings.findOneAndUpdate(
    { guildId },
    { $set: update },
    { returnDocument: 'after', upsert: true, runValidators: true }
  );
  if (update['autorole.restoreEnabled'] === false) await SavedMemberRoles.deleteMany({ guildId });
  return toResponse(doc);
}
