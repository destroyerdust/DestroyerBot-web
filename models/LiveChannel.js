/**
 * Streamers that servers follow, shared by all servers. Only the bot writes these.
 * The indexes are in the bot's models/LiveChannel.js. Keep the fields the same there.
 * @module models/LiveChannel
 */

import mongoose from 'mongoose';

const liveChannelSchema = new mongoose.Schema({
  platform: { type: String, required: true },
  // Every name that leads here, as the settings store it. Old ones stay, for channels that were renamed
  names: { type: [String], required: true },
  platformId: { type: String, default: null },
  // The name to show
  name: { type: String, required: true },
  // Why the bot can't check it
  problem: { type: String, enum: ['notFound', 'limit', 'notSetUp', null], default: null },
  // 'ending' means that the stream stopped less than 10 minutes ago and may come back
  status: { type: String, enum: ['offline', 'live', 'ending'], default: 'offline' },
  streamId: { type: String, default: null },
  currentStreamId: { type: String, default: null },
  title: { type: String, default: '' },
  game: { type: String, default: '' },
  imageUrl: { type: String, default: null },
  startedAt: { type: Date, default: null },
  endedAt: { type: Date, default: null },
  lastLiveAt: { type: Date, default: null },
  announceUntil: { type: Date, default: null },
  lastCheckedAt: { type: Date, default: null },
  // Since when the platform doesn't know the account any more
  failingSince: { type: Date, default: null },
});

const LiveChannel = mongoose.model('LiveChannel', liveChannelSchema);

export default LiveChannel;
