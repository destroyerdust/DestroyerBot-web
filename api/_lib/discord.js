/**
 * Discord API interaction utilities with MongoDB caching support.
 * Provides helper functions for fetching guild and channel data with rate limit logging.
 * @module api/_lib/discord
 */

import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { connectToDatabase } from './db.js';
import GuildCache from '../../models/GuildCache.js';
import ChannelCache from '../../models/ChannelCache.js';

/**
 * Logs Discord API call information for debugging and monitoring.
 * Includes the endpoint, HTTP method, and timestamp.
 *
 * @param {string} endpoint - The Discord API endpoint being called (e.g., '/users/@me/guilds')
 * @param {string} [method='GET'] - The HTTP method (GET, POST, etc.)
 * @returns {void}
 *
 * @example
 * logDiscordAPICall('/guilds/123456/channels', 'GET');
 */
export function logDiscordAPICall(endpoint, method = 'GET') {
  console.log(`🔵 Discord API Call: ${method} ${endpoint} at ${new Date().toISOString()}`);
}

/**
 * Logs Discord API response information including rate limit details.
 * Helps monitor API usage and identify potential rate limiting issues.
 *
 * @param {string} endpoint - The Discord API endpoint that was called
 * @param {number} status - HTTP response status code
 * @param {Headers} headers - Response headers object containing rate limit information
 * @returns {void}
 *
 * @example
 * const response = await fetch('https://discord.com/api/users/@me');
 * logDiscordAPIResponse('/users/@me', response.status, response.headers);
 */
export function logDiscordAPIResponse(endpoint, status, headers) {
  const rateLimit = {
    limit: headers.get('x-ratelimit-limit'),
    remaining: headers.get('x-ratelimit-remaining'),
    reset: headers.get('x-ratelimit-reset'),
    resetAfter: headers.get('x-ratelimit-reset-after'),
    bucket: headers.get('x-ratelimit-bucket'),
  };

  console.log(`📊 Discord API Response: ${endpoint}`);
  console.log(`   Status: ${status}`);
  console.log(`   Rate Limit: ${rateLimit.remaining}/${rateLimit.limit} remaining`);
  if (rateLimit.reset) {
    const resetDate = new Date(parseInt(rateLimit.reset) * 1000);
    console.log(`   Resets at: ${resetDate.toISOString()} (in ${rateLimit.resetAfter}s)`);
  }

  if (status === 429) {
    console.error(`❌ RATE LIMITED on ${endpoint}`);
    console.error(`   Retry after: ${headers.get('retry-after')} seconds`);
  }
}

const MAX_TRIES = 4;
const MAX_WAIT_SECONDS = 2;

/**
 * Tries a request again when Discord asks to wait a moment. Discord allows five member lookups a
 * second in a server, and a leaderboard page needs ten.
 *
 * @param {() => Promise} request - Throws an error with `retryAfter` in seconds when it must wait.
 *   Discord only reports seconds when the address has an API version, such as /api/v10
 * @returns {Promise} The result of the request
 */
export async function retryWhenLimited(request) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (attempt === MAX_TRIES || !(error.retryAfter <= MAX_WAIT_SECONDS)) throw error;
      await wait(error.retryAfter * 1000);
    }
  }
}

/**
 * Calls Discord as the bot.
 *
 * @param {string} method - HTTP method
 * @param {string} path - Path after the API version, for example `/guilds/1`
 * @param {Object} [body] - JSON body
 * @returns {Promise<Object|null>} Discord's answer, or null when it has no content
 * @throws {Error} When Discord refuses. `status` is the HTTP status, `code` Discord's own error code,
 *   and `retryAfter` is how many seconds to wait when there were too many requests
 */
export async function callDiscord(method, path, body) {
  logDiscordAPICall(path, method);
  const response = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: {
      Authorization: `Bot ${process.env.BOT_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
  });
  logDiscordAPIResponse(path, response.status, response.headers);
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`Discord answered ${response.status} for ${method} ${path}`);
    const { status } = response;
    throw Object.assign(error, { status, code: data.code, retryAfter: data.retry_after });
  }
  return data;
}

/**
 * Fetches user's Discord guilds with MongoDB caching to reduce API calls.
 * Implements a 5-minute cache TTL (Time To Live).
 *
 * The cache is keyed by a hash of the access token, so a cache hit proves the caller
 * holds a token that Discord accepted. Never key it by a client-supplied user ID.
 *
 * @async
 * @param {string} token - Discord OAuth access token (Bearer token)
 * @returns {Promise<Object>} Result object containing guilds array and cache status
 * @returns {Array<Object>} returns.guilds - Array of guild objects from Discord API
 * @returns {boolean} [returns.fromCache] - Whether data was served from cache
 * @returns {boolean} [returns.error] - Whether an error occurred
 * @returns {number} [returns.status] - HTTP status code if error occurred
 * @returns {string} [returns.message] - Error message if applicable
 *
 * @example
 * const result = await getCachedUserGuilds(token);
 * if (result.error) {
 *   return res.status(result.status || 500).json({ error: 'Failed to fetch guilds' });
 * }
 * const guilds = result.guilds;
 */
export async function getCachedUserGuilds(token) {
  const GUILD_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  try {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await connectToDatabase();

    // Check MongoDB cache first
    const cached = await GuildCache.findOne({ tokenHash });

    if (cached && Date.now() - new Date(cached.cachedAt).getTime() < GUILD_CACHE_TTL) {
      console.log(`✅ Serving guilds from MongoDB cache`);
      return { guilds: cached.guilds, fromCache: true };
    }

    // Cache miss or expired - fetch from Discord
    logDiscordAPICall('/users/@me/guilds', 'GET');
    const guildsResponse = await fetch('https://discord.com/api/users/@me/guilds', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    logDiscordAPIResponse('/users/@me/guilds', guildsResponse.status, guildsResponse.headers);

    if (!guildsResponse.ok) {
      return { error: true, status: guildsResponse.status };
    }

    const guilds = await guildsResponse.json();

    // Update cache in MongoDB
    await GuildCache.findOneAndUpdate(
      { tokenHash },
      {
        tokenHash,
        guilds,
        cachedAt: new Date()
      },
      { upsert: true }
    );
    console.log(`✅ Cached guilds in MongoDB`);

    return { guilds, fromCache: false };
  } catch (error) {
    console.error('Error in getCachedUserGuilds:', error);
    return { error: true, message: error.message };
  }
}

/**
 * Checks for the MANAGE_GUILD (0x20) or ADMINISTRATOR (0x08) permission.
 *
 * @param {Object} guild - Guild object from getCachedUserGuilds
 * @returns {boolean} Whether the user can manage the guild
 */
export function canManageGuild(guild) {
  return (parseInt(guild.permissions) & (0x20 | 0x08)) !== 0;
}

/**
 * Finds a guild the token's owner can manage. The guild router uses this for every route
 * that has no other access rule. Any other guild-specific endpoint must use it too.
 *
 * @async
 * @param {string} token - Discord OAuth access token
 * @param {string} guildId - Discord guild ID
 * @returns {Promise<{guild: Object}|{status: number, error: string}>} The guild, or the error response to send
 */
export async function getManageableGuild(token, guildId) {
  const result = await getCachedUserGuilds(token);

  if (result.error) {
    return { status: result.status || 500, error: 'Failed to fetch guilds' };
  }

  const guild = result.guilds.find(g => g.id === guildId);

  if (!guild) {
    return { status: 404, error: 'Guild not found or no access' };
  }

  if (!canManageGuild(guild)) {
    return { status: 403, error: 'Insufficient permissions' };
  }

  return { guild };
}

// Discord's channel types
export const TEXT = 0;
export const ANNOUNCEMENT = 5;

/**
 * Fetches guild channels with MongoDB caching and fallback handling.
 * Implements a 5-minute cache TTL. Falls back to stale cache if rate limited.
 * Returns only text and announcement channels.
 *
 * @async
 * @param {string} guildId - Discord guild (server) ID
 * @param {string} botToken - Discord bot token for API authentication (without 'Bot' prefix)
 * @returns {Promise<Object>} Result object containing channels and optional warnings
 * @returns {Array<Object>} returns.channels - Array of {id, name, position, isAnnouncement}
 * @returns {boolean} [returns.fromCache] - Whether data was served from cache
 * @returns {string} [returns.warning] - Warning message if bot token missing or rate limited
 *
 * @example
 * const result = await getCachedGuildChannels(guildId, process.env.BOT_TOKEN);
 * if (result.warning) {
 *   console.warn(result.warning);
 * }
 * return res.json({ channels: result.channels });
 */
export async function getCachedGuildChannels(guildId, botToken) {
  const CHANNEL_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  try {
    await connectToDatabase();

    // Check MongoDB cache first
    const cached = await ChannelCache.findOne({ guildId });

    if (cached && Date.now() - new Date(cached.cachedAt).getTime() < CHANNEL_CACHE_TTL) {
      console.log(`✅ Serving channels from MongoDB cache for guild ${guildId}`);
      return { channels: cached.channels, fromCache: true };
    }

    // Cache miss or expired - fetch from Discord
    if (!botToken) {
      console.warn('⚠️  BOT_TOKEN not configured - channel selection will be unavailable');
      return {
        channels: [],
        warning: 'Bot token not configured. Please add BOT_TOKEN to your .env.local file to enable channel selection.'
      };
    }

    logDiscordAPICall(`/guilds/${guildId}/channels`, 'GET');
    const channelsResponse = await fetch(`https://discord.com/api/guilds/${guildId}/channels`, {
      headers: {
        Authorization: `Bot ${botToken}`,
      },
    });
    logDiscordAPIResponse(`/guilds/${guildId}/channels`, channelsResponse.status, channelsResponse.headers);

    if (!channelsResponse.ok) {
      const errorText = await channelsResponse.text();
      console.error('Failed to fetch channels:', errorText);
      console.error('Status:', channelsResponse.status);

      // If rate limited and we have old cache, use it
      if (channelsResponse.status === 429 && cached) {
        console.log('⚠️  Rate limited, using stale MongoDB cache');
        return {
          channels: cached.channels,
          warning: 'Using cached data due to rate limiting.'
        };
      }

      return {
        channels: [],
        warning: channelsResponse.status === 429
          ? 'Rate limited by Discord. Please wait a moment and refresh the page.'
          : 'Unable to fetch channels. Please ensure the bot is in the guild and has proper permissions.'
      };
    }

    const channels = await channelsResponse.json();

    const textChannels = channels
      .filter(({ type }) => type === TEXT || type === ANNOUNCEMENT)
      .map(channel => ({
        id: channel.id,
        name: channel.name,
        position: channel.position,
        isAnnouncement: channel.type === ANNOUNCEMENT
      }))
      .sort((a, b) => a.position - b.position);

    // Update cache in MongoDB
    await ChannelCache.findOneAndUpdate(
      { guildId },
      {
        guildId,
        channels: textChannels,
        cachedAt: new Date()
      },
      { upsert: true }
    );
    console.log(`✅ Cached channels in MongoDB for guild ${guildId}`);

    return { channels: textChannels, fromCache: false };
  } catch (error) {
    console.error('Error in getCachedGuildChannels:', error);
    return {
      channels: [],
      warning: 'An error occurred while fetching channels.'
    };
  }
}

const UNKNOWN_MEMBER = 10007;
const UNKNOWN_USER = 10013;
const MAX_FOUND = 25;

/** Address of a member's avatar. `avatar` is the one that they picked for the server. */
export function getAvatarUrl(guildId, { user, avatar }) {
  const path = avatar
    ? `guilds/${guildId}/users/${user.id}/avatars/${avatar}.png?size=64`
    : user.avatar && `avatars/${user.id}/${user.avatar}.png?size=64`;
  // Discord picks the default avatar from the user ID in this way
  return `https://cdn.discordapp.com/${path || `embed/avatars/${(BigInt(user.id) >> 22n) % 6n}.png`}`;
}

/** Picks what the dashboard uses from a member as Discord sends it. */
export const toMember = (guildId, member) => ({
  userId: member.user.id,
  name: member.nick ?? member.user.global_name ?? member.user.username,
  username: member.user.username,
  avatarUrl: getAvatarUrl(guildId, member),
  isBot: Boolean(member.user.bot),
  // They have not accepted the server's rules yet
  isPending: Boolean(member.pending),
  roleIds: member.roles,
  joinedAt: new Date(member.joined_at),
});

/**
 * Looks up one member. Never cached, because changing XP relies on it.
 *
 * @param {string} guildId - Discord guild (server) ID
 * @param {string} userId - Discord user ID
 * @returns {Promise<{userId: string, name: string, username: string, avatarUrl: string, isBot: boolean, isPending: boolean, roleIds: string[], joinedAt: Date}|null>}
 *   Null when they are not in the server
 * @throws {Error} When Discord does not answer
 */
export async function getMember(guildId, userId) {
  const path = `/guilds/${guildId}/members/${userId}`;
  try {
    return toMember(guildId, await retryWhenLimited(() => callDiscord('GET', path)));
  } catch (error) {
    if ([UNKNOWN_MEMBER, UNKNOWN_USER].includes(error.code)) return null;
    throw error;
  }
}

/**
 * Finds up to 25 members whose username or nickname starts with a text. Bots are left out.
 *
 * @param {string} guildId - Discord guild (server) ID
 * @param {string} text
 * @returns {Promise<Object[]>} Members as in getMember
 * @throws {Error} When Discord does not answer
 */
export async function searchMembers(guildId, text) {
  const query = new URLSearchParams({ query: text, limit: MAX_FOUND });
  const found = await callDiscord('GET', `/guilds/${guildId}/members/search?${query}`);
  return found.map(member => toMember(guildId, member)).filter(({ isBot }) => !isBot);
}
