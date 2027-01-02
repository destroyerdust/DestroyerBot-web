/**
 * @module api/_guilds/settings
 */

import { connectToDatabase } from '../_lib/db.js';
import { loadGuildSettings, saveGuildSettings } from '../_lib/guildSettings.js';
import { checkAutorole } from '../_lib/autorole.js';
import { checkBirthday } from '../_lib/birthday.js';
import { checkGiveaway } from '../_lib/giveaway.js';
import { checkLeveling } from '../_lib/leveling.js';
import { checkLive } from '../_lib/live.js';

// Each one gets the changes and the stored settings of its section, and who asks. It returns the
// changes to save, or throws a UserError
const CHECKS = {
  autorole: checkAutorole,
  leveling: checkLeveling,
  birthday: checkBirthday,
  giveaway: checkGiveaway,
  live: checkLive,
};

/**
 * POST /api/guilds/:guildId/settings saves the settings in the body and leaves the others alone.
 *
 * Request Body: JSON object containing guild settings
 * - prefix: string - Command prefix (e.g., '!')
 * - welcome: object
 *   - enabled: boolean
 *   - channelId: string|null
 *   - message: string
 * - logs: object
 *   - enabled: boolean (not stored, false clears channelId)
 *   - channelId: string|null
 *   - messageCreate: boolean
 *   - messageDelete: boolean
 * - leveling: object, only the fields that changed
 *   - enabled: boolean
 *   - xpMin, xpMax: number - 1 to 1000, xpMin at most xpMax
 *   - cooldownSeconds: number - 0 to 3600
 *   - announceMode: 'current'|'fixed'|'off'
 *   - announceChannelId: string|null - Required when announceMode is 'fixed'
 *   - message: string - Up to 2000 characters
 *   - excludedChannelIds, excludedRoleIds: string[] - Up to 25 each
 *   - rewards: { level: number, roleId: string }[] - Up to 25, one per level, levels 1 to 500
 *   - rewardMode: 'keepAll'|'highestOnly'
 *   - maxLevel: number - 1 to 838
 * - birthday: object, only the fields that changed
 *   - enabled: boolean - Needs a channel
 *   - channelId: string|null
 *   - message: string - Up to 1000 characters
 *   - hour: number - 0 to 23
 *   - timezone: string - A name such as 'America/New_York'
 *   - roleId: string|null
 *   - showAge: boolean
 * - giveaway: object, only the fields that changed
 *   - hostRoleIds: string[] - Up to 25
 *   - dmWinners: boolean
 * - live: object, only the fields that changed
 *   - enabled: boolean - Needs a channel
 *   - channelId: string|null
 *   - message: string - Up to 1000 characters
 *   - roleId: string|null
 *   - onEnd: 'edit'|'delete'
 *   - streamers: { platform: 'twitch'|'kick'|'youtube', name: string, channelId, message, roleId }[] -
 *     Up to 25. name is a name or link. null in the last three uses the setting above
 * - filterProfanity: boolean
 * - antiSpam: boolean
 * - linkFilter: boolean
 * - logMembers: boolean
 * - logModeration: boolean
 *
 * Response: { success: true, settings }, with every setting of the guild
 *
 * Error Responses: 400 an autorole, leveling, birthday, giveaway or live alert setting is not
 * allowed, 502 Discord could not confirm newly added roles
 */
export async function saveSettings(req, access) {
  const { guildId } = access;
  await connectToDatabase();

  const changes = { ...req.body };
  const stored = await loadGuildSettings(guildId);
  for (const [section, check] of Object.entries(CHECKS)) {
    if (changes[section] === undefined) continue;
    changes[section] = await check(changes[section], stored[section], access);
  }

  return { success: true, settings: await saveGuildSettings(guildId, changes) };
}
