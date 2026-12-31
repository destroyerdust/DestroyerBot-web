/**
 * @module api/_guilds/list
 */

import { canManageGuild, getCachedUserGuilds } from '../_lib/discord.js';
import { UserError } from '../_lib/userError.js';

/**
 * GET /api/guilds lists the guilds where the user has Manage Server or Administrator.
 *
 * Response: { guilds: [{ id, name, icon, owner, permissions }] }
 * When Discord refuses, its status is passed on.
 */
export async function listGuilds(req, { token }) {
  const { guilds, error, status = 500 } = await getCachedUserGuilds(token);
  if (error) throw new UserError('Failed to fetch guilds', status);

  return {
    guilds: guilds
      .filter(canManageGuild)
      .map(({ id, name, icon, owner, permissions }) => ({ id, name, icon, owner, permissions })),
  };
}
