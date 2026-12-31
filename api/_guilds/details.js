/**
 * @module api/_guilds/details
 */

import { connectToDatabase } from '../_lib/db.js';
import { loadGuildSettings } from '../_lib/guildSettings.js';

/**
 * GET /api/guilds/:guildId returns the guild and its settings, or the defaults when it has none.
 *
 * Response: { guild: { id, name, icon, owner }, settings }. models/GuildSettings.js has the
 * settings, and `settings.logs.enabled` is added to them
 */
export async function getDetails(req, { guildId, guild }) {
  await connectToDatabase();
  const settings = await loadGuildSettings(guildId);
  const { id, name, icon, owner } = guild;
  return { guild: { id, name, icon, owner }, settings };
}
