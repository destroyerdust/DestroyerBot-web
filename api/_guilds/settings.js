/**
 * @module api/_guilds/settings
 */

import { connectToDatabase } from '../_lib/db.js';
import { saveGuildSettings } from '../_lib/guildSettings.js';
import { checkAutorole } from '../_lib/autorole.js';
import { checkBirthday } from '../_lib/birthday.js';
import { checkGiveaway } from '../_lib/giveaway.js';
import { checkLeveling } from '../_lib/leveling.js';
import { checkLive } from '../_lib/live.js';
import { checkTickets } from '../_lib/tickets.js';
import { UserError } from '../_lib/userError.js';
import { requestPanel } from './ticketPanel.js';

const PANEL_FIELDS = ['types', 'panelChannelId', 'panelTitle', 'panelDescription'];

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
 * - tickets: object, only the fields that changed
 *   - types: { id?: string, name: string, description, emoji, staffRoleIds: string[] }[] - Up to 10,
 *     with up to 10 staff roles each. A new type has no id
 *   - savedTypes: the types that the page loaded. Needed with types
 *   - panelChannelId: string|null - Where members open tickets. Needs a type
 *   - panelTitle: string - Up to 100 characters
 *   - panelDescription: string - Up to 2000 characters
 *   - transcriptChannelId: string|null
 *   - maxOpenPerMember: number - 1 to 5
 *   - autoCloseDays: number - 0 to 30, where 0 turns it off
 * - filterProfanity: boolean
 * - antiSpam: boolean
 * - linkFilter: boolean
 * - logMembers: boolean
 * - logModeration: boolean
 *
 * Response: { success: true, settings }, with every setting of the guild
 *
 * Error Responses: 400 an autorole, leveling, birthday, giveaway, live alert or ticket setting is
 * not allowed, 409 someone else changed the ticket types, 502 Discord could not confirm newly added
 * roles
 */
export async function saveSettings(req, { token, guildId }) {
  await connectToDatabase();

  const problem =
    (await checkAutorole(token, guildId, req.body?.autorole)) ??
    (await checkLeveling(token, guildId, req.body?.leveling)) ??
    (await checkBirthday(token, guildId, req.body?.birthday)) ??
    checkGiveaway(req.body?.giveaway);

  if (problem) throw new UserError(problem.error, problem.status);

  const live = await checkLive(token, guildId, req.body?.live);

  const tickets = await checkTickets(token, guildId, req.body?.tickets);

  const settings = await saveGuildSettings(guildId, { ...req.body, live, tickets });
  const { panelChannelId, panelMessageId } = settings.tickets;
  const hasPanel = panelChannelId !== null || panelMessageId !== null;
  if (hasPanel && PANEL_FIELDS.some(field => tickets?.[field] !== undefined)) {
    await requestPanel(guildId);
  }
  return { success: true, settings };
}
