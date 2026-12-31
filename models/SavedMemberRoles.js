/**
 * Roles of members who left, saved by the bot. The dashboard only deletes them.
 * The full schema and its indexes are in the bot's models/SavedMemberRoles.js.
 * @module models/SavedMemberRoles
 */

import mongoose from 'mongoose';

const savedMemberRolesSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
});

const SavedMemberRoles = mongoose.model('SavedMemberRoles', savedMemberRolesSchema, 'savedmemberroles');

export default SavedMemberRoles;
