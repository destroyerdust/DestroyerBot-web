/**
 * Passes each request under /api/guilds to its handler. All of them share one Vercel function,
 * because the Hobby plan allows 12.
 * @module api/_guilds/router
 */

import { requireAuth } from '../_lib/auth.js';
import { corsMiddleware } from '../_lib/cors.js';
import { connectToDatabase } from '../_lib/db.js';
import { getManageableGuild } from '../_lib/discord.js';
import { UserError } from '../_lib/userError.js';

const ADDRESS = /^\/api\/guilds(?:\/(\d+)(\/.*)?)?$/;

/** Reads the address and not req.query, because a caller can replace its guildId with ?guildId= */
function parseAddress(url) {
  const match = url.split('?')[0].match(ADDRESS);
  if (!match) return {};
  const [, guildId, rest = ''] = match;
  return { guildId, address: guildId ? `/:guildId${rest}` : '/' };
}

async function manageServer(token, guildId) {
  const { guild, status, error } = await getManageableGuild(token, guildId);
  if (!guild) throw new UserError(error, status);
  return { guild };
}

/** Access rule for a route that is not about one server. */
export const loginOnly = () => ({});

/**
 * Creates the function for a table of routes. Its keys are the part of the address after /api/guilds.
 *
 * Every route needs a login. A route is:
 * - methods: handlers by HTTP method. A handler gets the request and { token, guildId } plus what
 *   the access rule returns. It returns the body of a 200 response, or throws a UserError
 * - access: optional rule that gets the token and the guild ID, and throws a UserError to refuse.
 *   Without it, the user needs Manage Server or Administrator, and the handler also gets { guild }
 * - outage: optional message to send with a 503 when MongoDB is unavailable
 *
 * Error Responses: 401 not authenticated, 403 no permission, 404 unknown address, or a guild that
 * was not found, 405 other methods, 500 anything unexpected, and what the handler throws
 *
 * @param {Object<string, {methods: Object<string, Function>, access?: Function, outage?: string}>} routes
 * @returns {Function} Vercel serverless function handler
 */
export function createGuildRouter(routes) {
  return corsMiddleware(async (req, res) => {
    const { guildId, address } = parseAddress(req.url);

    if (!Object.hasOwn(routes, address)) {
      return res.status(404).json({ error: 'Not found' });
    }

    const { methods, access = manageServer, outage } = routes[address];

    if (!Object.hasOwn(methods, req.method)) {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
      const { token } = requireAuth(req);

      // Goes before the access rule, because getManageableGuild hides that the database is down
      if (outage) await connectToDatabase();

      const granted = await access(token, guildId);
      const body = await methods[req.method](req, { token, guildId, ...granted });
      return res.status(200).json(body);
    } catch (error) {
      if (error.message === 'Not authenticated') {
        return res.status(401).json({ error: 'Not authenticated' });
      }
      if (error instanceof UserError) {
        return res.status(error.status).json({ error: error.message });
      }

      console.error(`Error in ${req.method} ${address}:`, error);

      // The driver's errors, and Mongoose's own when it can't connect
      if (outage && /^Mongo/.test(error.name)) {
        return res.status(503).json({ error: outage });
      }

      return res.status(500).json({ error: 'Internal server error' });
    }
  });
}
