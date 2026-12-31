/**
 * The XP of a member. The bot writes these on every message. Keep the fields and indexes the same
 * as in the bot's models/MemberLevel.js.
 * @module models/MemberLevel
 */

import mongoose from 'mongoose';

const memberLevelSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  xp: { type: Number, default: 0 },
  lastXpAt: { type: Date, default: null },
  joinedAt: { type: Date, default: null },
  inGuild: { type: Boolean, default: true },
});

memberLevelSchema.index({ guildId: 1, userId: 1 }, { name: 'guild_member', unique: true });
memberLevelSchema.index({ guildId: 1, inGuild: 1, xp: -1, userId: 1 }, { name: 'leaderboard' });

const MemberLevel = mongoose.model('MemberLevel', memberLevelSchema);

export default MemberLevel;
