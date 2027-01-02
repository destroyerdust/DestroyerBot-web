/**
 * @module api/_guilds/live
 */

import LiveChannel from '../../models/LiveChannel.js';
import { loadGuildSettings } from '../_lib/guildSettings.js';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

// Must match getUrl of each platform in the bot's utils/livePlatforms
const URLS = {
  twitch: ({ name }) => `https://www.twitch.tv/${name.toLowerCase()}`,
  kick: ({ name }) => `https://kick.com/${name}`,
  youtube: ({ platformId }) => `https://www.youtube.com/channel/${platformId}/live`,
};

function getState(channel) {
  if (!channel) return 'checking';
  if (channel.problem) return channel.problem;
  if (channel.failingSince && Date.now() - channel.failingSince > DAY) return 'failing';
  // Without a recent check the stream may be over. The bot only checks where alerts are on
  const isRecent = Date.now() - channel.lastCheckedAt < HOUR;
  return channel.status === 'live' && isRecent ? 'live' : 'offline';
}

/**
 * GET /api/guilds/:guildId/live lists the streamers that are stored in the settings, with what the
 * bot knows about them.
 *
 * Response: { streamers: [{ platform, name, state, displayName, title, url }] }
 * - name is the one in the settings, displayName the one to show
 * - state is 'checking' until the bot has looked up the streamer, 'notFound', 'limit' when the bot
 *   can't follow more channels, 'notSetUp' when the bot has no keys for the platform, 'failing' when
 *   the account is gone for more than a day, 'offline' or 'live'
 * - title is empty unless the streamer is live
 * - url is null until the bot has found the streamer
 */
export async function listStreamers(req, { guildId }) {
  const { streamers } = (await loadGuildSettings(guildId)).live;
  // MongoDB refuses an empty $or
  if (streamers.length === 0) return { streamers: [] };
  const channels = await LiveChannel.find({
    $or: streamers.map(({ platform, name }) => ({ platform, names: name })),
  }).lean();

  const toResponse = ({ platform, name }) => {
    const channel = channels.find(
      other => other.platform === platform && other.names.includes(name)
    );
    const state = getState(channel);
    return {
      platform,
      name,
      state,
      displayName: channel?.name ?? name,
      title: state === 'live' ? channel.title : '',
      url: channel?.platformId ? URLS[platform](channel) : null,
    };
  };
  return { streamers: streamers.map(toResponse) };
}
