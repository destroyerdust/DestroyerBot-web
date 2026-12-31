/**
 * @module api/_guilds/roles
 */

import { getGuildRoles } from '../_lib/autorole.js';

/**
 * GET /api/guilds/:guildId/roles lists the roles for the dashboard to pick from, highest first and
 * without @everyone.
 * Environment Variables: BOT_TOKEN
 *
 * Response: { roles: [{ id, name, botCanGive, userCanPick }], warning?: string }
 * `warning` is set when there is no role to pick, or the bot can't give out roles. When Discord does not answer, `roles` is empty too.
 */
export async function listRoles(req, { token, guildId }) {
  try {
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

    return { roles, ...(warning && { warning }) };
  } catch (error) {
    console.error('Error fetching guild roles:', error);
    return {
      roles: [],
      warning: 'Could not load the roles. Check that the bot is in the server.',
    };
  }
}
