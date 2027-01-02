/**
 * @module api/_guilds/list
 */

import GuildSettings from '../../models/GuildSettings.js';
import { canManageGuild, getCachedUserGuilds } from '../_lib/discord.js';
import { ticketStaff } from '../_lib/ticketAccess.js';
import { UserError } from '../_lib/userError.js';

/** Finds the guilds whose tickets the user answers. Discord is only asked about guilds with tickets. */
async function findTicketGuildIds(token, guilds) {
  if (guilds.length === 0) return [];
  const withTickets = await GuildSettings.find(
    { guildId: { $in: guilds.map(({ id }) => id) }, 'tickets.types.0': { $exists: true } },
    'guildId'
  ).lean();
  const answers = await Promise.allSettled(
    withTickets.map(({ guildId }) => ticketStaff(token, guildId))
  );
  return withTickets
    .filter((_, index) => answers[index].status === 'fulfilled')
    .map(({ guildId }) => guildId);
}

/**
 * GET /api/guilds lists the guilds where the user has Manage Server or Administrator, or answers
 * tickets.
 *
 * Response: { guilds: [{ id, name, icon, owner, permissions, access? }] }
 * `access` is 'tickets' when the user may only open the ticket inbox. A guild that Discord does not
 * answer for is left out then.
 * When Discord refuses, its status is passed on.
 */
export async function listGuilds(req, { token }) {
  const { guilds, error, status = 500 } = await getCachedUserGuilds(token);
  if (error) throw new UserError('Failed to fetch guilds', status);

  const others = guilds.filter(guild => !canManageGuild(guild));
  const ticketGuildIds = await findTicketGuildIds(token, others);
  return {
    guilds: guilds
      .filter(guild => canManageGuild(guild) || ticketGuildIds.includes(guild.id))
      .map(({ id, name, icon, owner, permissions }) => ({
        id,
        name,
        icon,
        owner,
        permissions,
        ...(ticketGuildIds.includes(id) && { access: 'tickets' }),
      })),
  };
}
