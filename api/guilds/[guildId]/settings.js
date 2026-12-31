/**
 * Guild settings update endpoint for saving bot configuration changes.
 * Handles POST requests to persist guild settings to MongoDB with permission verification.
 * @module api/guilds/[guildId]/settings
 */

import { corsMiddleware } from '../../_lib/cors.js';
import { requireAuth } from '../../_lib/auth.js';
import { getManageableGuild } from '../../_lib/discord.js';
import { connectToDatabase } from '../../_lib/db.js';
import { saveGuildSettings } from '../../_lib/guildSettings.js';
import { checkAutorole } from '../../_lib/autorole.js';
import { checkLeveling } from '../../_lib/leveling.js';

/**
 * Vercel serverless function handler for updating guild bot settings.
 * Validates user permissions, then upserts settings to MongoDB.
 *
 * HTTP Method: POST only
 *
 * Authentication: Required (via cookies)
 * - Requires discord_token cookie
 *
 * URL Parameters:
 * - guildId: Discord guild (server) ID from URL path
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
 * Permission Requirements:
 * - User must have MANAGE_GUILD (0x00000020) or ADMINISTRATOR (0x00000008) permission
 *
 * Database Operations:
 * - Connects to MongoDB
 * - Performs upsert (create if not exists, update if exists)
 * - Runs Mongoose validators on update
 * - Returns updated document
 *
 * Response format:
 * {
 *   success: true,
 *   settings: {
 *     guildId: string,
 *     prefix: string,
 *     welcome: { enabled, channelId, message },
 *     logs: { enabled, channelId, messageCreate, messageDelete },
 *     leveling: { every field listed above },
 *     filterProfanity: boolean,
 *     antiSpam: boolean,
 *     linkFilter: boolean,
 *     logMembers: boolean,
 *     logModeration: boolean,
 *     createdAt: string,
 *     updatedAt: string
 *   }
 * }
 *
 * Error Responses:
 * - 400: Guild ID is required, or an autorole or leveling setting is not allowed
 * - 401: Not authenticated
 * - 403: Insufficient permissions (user lacks MANAGE_GUILD)
 * - 404: Guild not found or user has no access
 * - 405: Method not allowed (non-POST request)
 * - 500: Internal server error or database failure
 * - 502: Discord could not confirm newly added autorole or reward roles
 *
 * @async
 * @param {Object} req - Vercel serverless request object
 * @param {string} req.method - HTTP method
 * @param {Object} req.query - URL query parameters
 * @param {string} req.query.guildId - Discord guild ID
 * @param {Object} req.body - Request body containing settings to save
 * @param {Object} req.cookies - Parsed cookies
 * @param {Object} res - Vercel serverless response object
 * @returns {Promise<void>} Sends JSON response with updated settings or error
 *
 * @example
 * // Request: POST /api/guilds/123456789/settings
 * // Cookies: discord_token=...
 * // Body: {
 * //   "prefix": "!",
 * //   "welcome": {
 * //     "enabled": true,
 * //     "channelId": "987654321",
 * //     "message": "Welcome {{user}}!"
 * //   },
 * //   "filterProfanity": true
 * // }
 * //
 * // Response: 200 OK
 * // {
 * //   "success": true,
 * //   "settings": {
 * //     "guildId": "123456789",
 * //     "prefix": "!",
 * //     "welcome": { "enabled": true, "channelId": "987654321", "message": "Welcome {{user}}!" },
 * //     "filterProfanity": true,
 * //     "createdAt": "2024-01-01T00:00:00.000Z",
 * //     "updatedAt": "2024-01-01T12:00:00.000Z"
 * //   }
 * // }
 */
async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { guildId } = req.query;

  if (!guildId) {
    return res.status(400).json({ error: 'Guild ID is required' });
  }

  try {
    // Check authentication
    const { token } = requireAuth(req);

    const { guild, status, error } = await getManageableGuild(token, guildId);

    if (!guild) {
      return res.status(status).json({ error });
    }

    // Connect to database and save settings
    await connectToDatabase();

    const problem =
      (await checkAutorole(token, guildId, req.body?.autorole)) ??
      (await checkLeveling(token, guildId, req.body?.leveling));

    if (problem) {
      return res.status(problem.status).json({ error: problem.error });
    }

    const settings = await saveGuildSettings(guildId, req.body);

    return res.status(200).json({ success: true, settings });
  } catch (error) {
    console.error('Error saving guild settings:', error);

    if (error.message === 'Not authenticated') {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    return res.status(500).json({ error: 'Internal server error' });
  }
}

export default corsMiddleware(handler);
