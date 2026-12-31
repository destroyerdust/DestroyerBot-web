/**
 * @module api/_guilds/settings
 */

import { connectToDatabase } from '../_lib/db.js';
import { saveGuildSettings } from '../_lib/guildSettings.js';
import { checkAutorole } from '../_lib/autorole.js';
import { checkLeveling } from '../_lib/leveling.js';
import { UserError } from '../_lib/userError.js';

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
 * - filterProfanity: boolean
 * - antiSpam: boolean
 * - linkFilter: boolean
 * - logMembers: boolean
 * - logModeration: boolean
 *
 * Response: { success: true, settings }, with every setting of the guild
 *
 * Error Responses: 400 an autorole or leveling setting is not allowed, 502 Discord could not
 * confirm newly added autorole or reward roles
 */
export async function saveSettings(req, { token, guildId }) {
  await connectToDatabase();

  const problem =
    (await checkAutorole(token, guildId, req.body?.autorole)) ??
    (await checkLeveling(token, guildId, req.body?.leveling));

  if (problem) throw new UserError(problem.error, problem.status);

  return { success: true, settings: await saveGuildSettings(guildId, req.body) };
}
