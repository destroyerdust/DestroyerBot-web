/**
 * Menus that let members pick their own roles. The bot and the dashboard both edit them.
 * The index on guildId is in the bot's models/RoleMenu.js. Keep the fields the same there.
 * @module models/RoleMenu
 */

import mongoose from 'mongoose';

const menuRoleSchema = new mongoose.Schema(
  {
    roleId: { type: String, required: true },
    label: { type: String, required: true },
    emoji: { type: String, default: null },
  },
  { _id: false }
);

const roleMenuSchema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    style: { type: String, enum: ['buttons', 'dropdown'], default: 'buttons' },
    mode: { type: String, enum: ['several', 'one'], default: 'several' },
    requiredRoleId: { type: String, default: null },
    // In display order
    roles: { type: [menuRoleSchema], default: [] },
    // Both are set while the menu is posted, and both are null otherwise
    channelId: { type: String, default: null },
    messageId: { type: String, default: null },
    createdBy: { type: String, required: true },
  },
  {
    timestamps: true,
    // The bot edits the same menus. Saving a menu that changed since it was loaded throws
    optimisticConcurrency: true,
  }
);

const RoleMenu = mongoose.model('RoleMenu', roleMenuSchema);

export default RoleMenu;
