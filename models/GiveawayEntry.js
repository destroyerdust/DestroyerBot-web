/**
 * Members who entered a giveaway. The bot adds and removes them, the dashboard only counts them.
 * The indexes are in the bot's models/GiveawayEntry.js, which allow one entry per member and delete
 * it at deleteAt. Keep the fields the same there.
 * @module models/GiveawayEntry
 */

import mongoose from 'mongoose';

const giveawayEntrySchema = new mongoose.Schema({
  giveawayId: { type: mongoose.Schema.Types.ObjectId, required: true },
  userId: { type: String, required: true },
  enteredAt: { type: Date, default: Date.now },
  deleteAt: { type: Date, required: true },
});

const GiveawayEntry = mongoose.model('GiveawayEntry', giveawayEntrySchema);

export default GiveawayEntry;
