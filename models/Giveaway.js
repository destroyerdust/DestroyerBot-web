/**
 * Giveaways. The dashboard adds them and asks for changes in `request`. Only the bot posts them,
 * picks winners and moves `status` past 'starting'.
 * The indexes are in the bot's models/Giveaway.js, which also deletes a giveaway at deleteAt.
 * Keep the fields the same there.
 * @module models/Giveaway
 */

import mongoose from 'mongoose';

const requestSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    action: { type: String, enum: ['start', 'end', 'cancel', 'reroll'], required: true },
    // The winner to replace in a reroll. null replaces all of them
    userId: { type: String, default: null },
    requestedAt: { type: Date, required: true },
  },
  { _id: false }
);

const announcementSchema = new mongoose.Schema(
  {
    nonce: { type: String, required: true, maxlength: 25 },
    isReroll: { type: Boolean, default: false },
    userIds: { type: [String], default: [] },
  },
  { _id: false }
);

const giveawaySchema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    channelId: { type: String, required: true },
    // null until the bot has posted it
    messageId: { type: String, default: null },
    hostId: { type: String, required: true },
    prize: { type: String, required: true },
    description: { type: String, default: '' },
    winnerCount: { type: Number, default: 1, min: 1, max: 20 },
    requiredRoleId: { type: String, default: null },
    minAccountDays: { type: Number, default: 0, min: 0 },
    minServerDays: { type: Number, default: 0, min: 0 },
    endsAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['starting', 'active', 'ended', 'cancelled', 'failed'],
      default: 'starting',
    },
    winnerIds: { type: [String], default: [] },
    pastWinnerIds: { type: [String], default: [] },
    endedAt: { type: Date, default: null },
    // Set by the dashboard. The bot clears it in the same update that applies it
    request: { type: requestSchema, default: null },
    // Why the bot could not do the last request
    problem: { type: String, default: null },
    // Winners the bot still has to tell in the channel
    announcement: { type: announcementSchema, default: null },
    deleteAt: { type: Date, required: true },
  },
  { timestamps: true }
);

const Giveaway = mongoose.model('Giveaway', giveawaySchema);

export default Giveaway;
