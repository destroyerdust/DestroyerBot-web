/**
 * @module api/_guilds/channels
 */

import { getCachedGuildChannels } from '../_lib/discord.js';

/**
 * GET /api/guilds/:guildId/channels lists the text and announcement channels by position,
 * cached for 5 minutes. Only giveaways can use announcement channels.
 * Environment Variables: BOT_TOKEN
 *
 * Response: { channels: [{ id, name, position, isAnnouncement }], warning?: string }
 * `warning` is set when the list is old or could not be loaded.
 */
export async function listChannels(req, { guildId }) {
  const { channels, warning } = await getCachedGuildChannels(guildId, process.env.BOT_TOKEN);
  return { channels, ...(warning && { warning }) };
}
