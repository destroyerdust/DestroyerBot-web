/**
 * Role menus endpoint. One file handles every action, because Vercel's Hobby plan allows 12 functions.
 * @module api/guilds/[guildId]/rolemenus
 */

import mongoose from 'mongoose';
import RoleMenu from '../../../models/RoleMenu.js';
import { corsMiddleware } from '../../_lib/cors.js';
import { requireAuth } from '../../_lib/auth.js';
import { getManageableGuild } from '../../_lib/discord.js';
import { connectToDatabase } from '../../_lib/db.js';
import {
  LIMIT_REACHED,
  checkBeforePosting,
  checkMenu,
  deletePost,
  publish,
  syncPost,
} from '../../_lib/roleMenu.js';
import { UserError } from '../../_lib/userError.js';

const MAX_MENUS = 25;
const MENU_CHANGED = 'This menu changed. Reload the page.';

const toResponse = menu => ({
  id: menu.id,
  version: menu.__v,
  title: menu.title,
  description: menu.description,
  style: menu.style,
  mode: menu.mode,
  requiredRoleId: menu.requiredRoleId,
  roles: menu.roles.map(({ roleId, label, emoji }) => ({ roleId, label, emoji })),
  channelId: menu.channelId,
  messageId: menu.messageId,
});

const menuNotFound = () => new UserError("That menu doesn't exist.", 404);

/** Filters on the guild too, so an admin can't reach the menus of another server. */
function menuFilter(guildId, id) {
  // The body is JSON, so an ID can be an object with a query operator
  if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) throw menuNotFound();
  return { _id: id, guildId };
}

async function findMenu(guildId, id) {
  const menu = await RoleMenu.findOne(menuFilter(guildId, id));
  if (!menu) throw menuNotFound();
  return menu;
}

const ACTIONS = {
  async create({ token, guildId, body }) {
    if ((await RoleMenu.countDocuments({ guildId })) >= MAX_MENUS) {
      throw new UserError(LIMIT_REACHED);
    }
    const { userId, fields } = await checkMenu(token, guildId, body.menu);
    return { menu: toResponse(await RoleMenu.create({ ...fields, guildId, createdBy: userId })) };
  },

  async save({ token, guildId, body }) {
    const menu = await findMenu(guildId, body.id);
    if (body.version !== menu.__v) throw new UserError(MENU_CHANGED, 409);
    const { fields } = await checkMenu(token, guildId, body.menu, menu);
    menu.set(fields);
    await menu.save();
    const warning = await syncPost(menu);
    return { menu: toResponse(menu), ...(warning && { warning }) };
  },

  async post({ token, guildId, body }) {
    const menu = await findMenu(guildId, body.id);
    await checkBeforePosting(token, menu);
    await publish(menu, body.channelId);
    return { menu: toResponse(menu) };
  },

  async delete({ guildId, body }) {
    const menu = await RoleMenu.findOneAndDelete(menuFilter(guildId, body.id));
    if (!menu) throw menuNotFound();
    if (menu.messageId) await deletePost(menu.channelId, menu.messageId);
    return { success: true };
  },
};

/**
 * Lists and changes the role menus of a guild the user can manage.
 *
 * HTTP Methods: GET and POST
 * Authentication: Required (discord_token cookie), with Manage Server or Administrator in the guild
 * Environment Variables: BOT_TOKEN
 *
 * GET response: { menus }, sorted by title
 * POST body and response, by action:
 * - { action: 'create', menu } returns { menu }
 * - { action: 'save', id, version, menu } returns { menu, warning? }. `warning` is set when the
 *   menu is saved but its post could not be updated
 * - { action: 'post', id, channelId } returns { menu }. Moves a menu that is already posted
 * - { action: 'delete', id } returns { success: true }
 *
 * A returned menu is { id, version, title, description, style, mode, requiredRoleId,
 * roles: [{ roleId, label, emoji }], channelId, messageId }. A sent menu has the fields from
 * title to roles.
 *
 * Error Responses: 400 no guild ID, unknown action or a value that is not allowed,
 * 401 not authenticated, 403 no permission, 404 guild or menu not found, 405 other methods,
 * 409 the menu changed since it was loaded, 502 Discord did not answer, 503 MongoDB is unavailable
 *
 * @async
 * @param {Object} req - Vercel serverless request object
 * @param {Object} res - Vercel serverless response object
 * @returns {Promise<void>} Sends the JSON response
 */
async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { guildId } = req.query;

  if (!guildId) {
    return res.status(400).json({ error: 'Guild ID is required' });
  }

  try {
    const { token } = requireAuth(req);

    // Goes first, because getManageableGuild hides that the database is down
    await connectToDatabase();

    const { guild, status, error } = await getManageableGuild(token, guildId);

    if (!guild) {
      return res.status(status).json({ error });
    }

    if (req.method === 'GET') {
      const menus = await RoleMenu.find({ guildId });
      menus.sort((a, b) => a.title.localeCompare(b.title));
      return res.status(200).json({ menus: menus.map(toResponse) });
    }

    const body = req.body ?? {};

    if (!Object.hasOwn(ACTIONS, body.action)) {
      return res.status(400).json({ error: 'Unknown action' });
    }

    return res.status(200).json(await ACTIONS[body.action]({ token, guildId, body }));
  } catch (error) {
    if (error.message === 'Not authenticated') {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    if (error instanceof UserError) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error instanceof mongoose.Error.VersionError) {
      return res.status(409).json({ error: MENU_CHANGED });
    }

    console.error('Error handling role menus:', error);

    // The driver's errors, and Mongoose's own when it can't connect
    if (/^Mongo/.test(error.name)) {
      return res
        .status(503)
        .json({ error: 'Role menus are unavailable right now. Try again later.' });
    }

    return res.status(500).json({ error: 'Internal server error' });
  }
}

export default corsMiddleware(handler);
