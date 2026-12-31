/**
 * @module api/_guilds/rolemenus
 */

import mongoose from 'mongoose';
import RoleMenu from '../../models/RoleMenu.js';
import {
  LIMIT_REACHED,
  checkBeforePosting,
  checkMenu,
  deletePost,
  publish,
  syncPost,
} from '../_lib/roleMenu.js';
import { UserError } from '../_lib/userError.js';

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
 * GET /api/guilds/:guildId/rolemenus lists the role menus by title.
 *
 * Response: { menus }. A menu is { id, version, title, description, style, mode, requiredRoleId,
 * roles: [{ roleId, label, emoji }], channelId, messageId }
 */
export async function listMenus(req, { guildId }) {
  const menus = await RoleMenu.find({ guildId });
  menus.sort((a, b) => a.title.localeCompare(b.title));
  return { menus: menus.map(toResponse) };
}

/**
 * POST /api/guilds/:guildId/rolemenus changes a role menu.
 * Environment Variables: BOT_TOKEN
 *
 * Body and response, by action:
 * - { action: 'create', menu } returns { menu }
 * - { action: 'save', id, version, menu } returns { menu, warning? }. `warning` is set when the
 *   menu is saved but its post could not be updated
 * - { action: 'post', id, channelId } returns { menu }. Moves a menu that is already posted
 * - { action: 'delete', id } returns { success: true }
 *
 * A sent menu has the fields from title to roles.
 *
 * Error Responses: 400 unknown action or a value that is not allowed, 404 menu not found,
 * 409 the menu changed since it was loaded, 502 Discord did not answer
 */
export async function changeMenu(req, { token, guildId }) {
  const body = req.body ?? {};

  if (!Object.hasOwn(ACTIONS, body.action)) throw new UserError('Unknown action');

  try {
    return await ACTIONS[body.action]({ token, guildId, body });
  } catch (error) {
    if (error instanceof mongoose.Error.VersionError) throw new UserError(MENU_CHANGED, 409);
    throw error;
  }
}
