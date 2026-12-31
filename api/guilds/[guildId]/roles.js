/**
 * Guild roles endpoint for picking roles in the dashboard.
 * @module api/guilds/[guildId]/roles
 */

import { corsMiddleware } from '../../_lib/cors.js';
import { requireAuth } from '../../_lib/auth.js';
import { getManageableGuild } from '../../_lib/discord.js';
import { getGuildRoles } from '../../_lib/autorole.js';

/**
 * Lists the roles of a guild the user can manage, highest first and without @everyone.
 *
 * HTTP Method: GET only
 * Authentication: Required (discord_token cookie), with Manage Server or Administrator in the guild
 * Environment Variables: BOT_TOKEN
 *
 * Response: { roles: [{ id, name, botCanGive, userCanPick }], warning?: string }
 * `warning` is set when there is no role to pick, or the bot can't give out roles. When Discord does not answer, `roles` is empty too.
 *
 * Error Responses: 400 no guild ID, 401 not authenticated, 403 no permission,
 * 404 guild not found or no access, 405 not a GET request
 *
 * @async
 * @param {Object} req - Vercel serverless request object
 * @param {Object} res - Vercel serverless response object
 * @returns {Promise<void>} Sends the JSON response
 */
async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { guildId } = req.query;

  if (!guildId) {
    return res.status(400).json({ error: 'Guild ID is required' });
  }

  try {
    const { token } = requireAuth(req);

    const { guild, status, error } = await getManageableGuild(token, guildId);

    if (!guild) {
      return res.status(status).json({ error });
    }

    const { roles, botCanManageRoles } = await getGuildRoles(token, guildId);

    let warning;
    if (!botCanManageRoles) {
      warning = "The bot can't give out roles, because it has no Manage Roles permission.";
    } else if (!roles.some(role => role.botCanGive)) {
      warning =
        "No roles to offer. In Discord, move the bot's role above the roles you want to give out.";
    } else if (!roles.some(role => role.botCanGive && role.userCanPick)) {
      warning = 'No roles to offer. You can only pick roles below your own highest role.';
    }

    return res.status(200).json({ roles, ...(warning && { warning }) });
  } catch (error) {
    if (error.message === 'Not authenticated') {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    console.error('Error fetching guild roles:', error);
    return res.status(200).json({
      roles: [],
      warning: 'Could not load the roles. Check that the bot is in the server.',
    });
  }
}

export default corsMiddleware(handler);
