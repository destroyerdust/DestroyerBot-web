/**
 * Mongoose schema and model for Discord guild (server) bot settings.
 * Stores configuration for bot features including prefix, welcome messages, logging, and moderation.
 * @module models/GuildSettings
 */

import mongoose from 'mongoose';

/**
 * Subdocument schema for log settings configuration.
 * Controls which events are logged and where log messages are sent.
 *
 * @typedef {Object} LogSettings
 * @property {string|null} channelId - Discord channel ID where logs are sent. The bot logs whenever this is set
 * @property {boolean} messageCreate - Log message creation events
 * @property {boolean} messageDelete - Log message deletion events
 */
const logSettingsSchema = new mongoose.Schema({
  channelId: {
    type: String,
    default: null,
  },
  messageCreate: {
    type: Boolean,
    default: true,
  },
  messageDelete: {
    type: Boolean,
    default: true,
  },
})

/**
 * Subdocument schema for welcome message settings.
 * Configures automatic welcome messages for new guild members.
 *
 * @typedef {Object} WelcomeSettings
 * @property {boolean} enabled - Whether welcome messages are enabled
 * @property {string|null} channelId - Discord channel ID where welcome messages are sent
 * @property {string} message - Welcome message template (supports placeholders like {{user}})
 */
const welcomeSettingsSchema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false,
  },
  channelId: {
    type: String,
    default: null,
  },
  message: {
    type: String,
    default: 'Welcome to the server!',
  },
})

/**
 * Subdocument schema for autorole settings. The bot has the same fields and limits.
 *
 * @typedef {Object} AutoroleSettings
 * @property {boolean} enabled - Whether new members and bots get roles
 * @property {string[]} roleIds - Roles for new members
 * @property {string[]} botRoleIds - Roles for new bots
 * @property {number} delayMinutes - Minutes to wait before members get their roles
 * @property {boolean} restoreEnabled - Whether returning members get their old roles back
 */
const autoroleSettingsSchema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false,
  },
  roleIds: {
    type: [String],
    default: [],
  },
  botRoleIds: {
    type: [String],
    default: [],
  },
  delayMinutes: {
    type: Number,
    default: 0,
    min: 0,
    max: 10080,
  },
  restoreEnabled: {
    type: Boolean,
    default: false,
  },
}, { _id: false })

/**
 * Subdocument schema for leveling settings. The bot has the same fields and limits.
 *
 * @typedef {Object} LevelingSettings
 * @property {boolean} enabled - Whether members earn XP by chatting
 * @property {number} xpMin - Least XP a message gives
 * @property {number} xpMax - Most XP a message gives
 * @property {number} cooldownSeconds - Seconds before a member can earn XP again
 * @property {string} announceMode - Post level-ups where the member chats ('current'), in one channel ('fixed') or not at all ('off')
 * @property {string|null} announceChannelId - Channel for the 'fixed' mode
 * @property {string} message - Level-up text (supports {user}, {username}, {guild} and {level})
 * @property {string[]} excludedChannelIds - Channels that earn no XP
 * @property {string[]} excludedRoleIds - Roles that earn no XP
 * @property {Array<{level: number, roleId: string}>} rewards - Roles given at a level, one per level
 * @property {string} rewardMode - Keep earlier reward roles ('keepAll') or only the highest ('highestOnly')
 * @property {number} maxLevel - Highest level a manager can give. Members can pass it by earning XP
 */
const levelingSettingsSchema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false,
  },
  xpMin: {
    type: Number,
    default: 15,
    min: 1,
    max: 1000,
  },
  xpMax: {
    type: Number,
    default: 25,
    min: 1,
    max: 1000,
  },
  cooldownSeconds: {
    type: Number,
    default: 60,
    min: 0,
    max: 3600,
  },
  announceMode: {
    type: String,
    default: 'current',
    enum: ['current', 'fixed', 'off'],
  },
  announceChannelId: {
    type: String,
    default: null,
  },
  message: {
    type: String,
    default: '{user} reached level {level}!',
    trim: true,
    maxlength: 2000,
  },
  excludedChannelIds: {
    type: [String],
    default: [],
  },
  excludedRoleIds: {
    type: [String],
    default: [],
  },
  rewards: {
    type: [
      new mongoose.Schema({
        level: {
          type: Number,
          required: true,
          min: 1,
          max: 500,
        },
        roleId: {
          type: String,
          required: true,
        },
      }, { _id: false }),
    ],
    default: [],
  },
  rewardMode: {
    type: String,
    default: 'keepAll',
    enum: ['keepAll', 'highestOnly'],
  },
  maxLevel: {
    type: Number,
    default: 500,
    min: 1,
    max: 838,
  },
}, { _id: false })

/**
 * Subdocument schema for birthday settings. The bot has the same fields and limits.
 *
 * @typedef {Object} BirthdaySettings
 * @property {boolean} enabled - Whether the bot posts birthdays
 * @property {string|null} channelId - Discord channel ID where the posts go
 * @property {string} message - The post (supports {users} and {guild})
 * @property {number} hour - Hour of the post in the timezone, 0 to 23
 * @property {string} timezone - Timezone name, such as America/New_York
 * @property {string|null} roleId - Role that members have for 24 hours
 * @property {boolean} showAge - Whether the ages of members who allow it are shown
 */
const birthdaySettingsSchema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false,
  },
  channelId: {
    type: String,
    default: null,
  },
  message: {
    type: String,
    default: 'Happy birthday {users}!',
    trim: true,
    maxlength: 1000,
  },
  hour: {
    type: Number,
    default: 9,
    min: 0,
    max: 23,
  },
  timezone: {
    type: String,
    default: 'America/New_York',
  },
  roleId: {
    type: String,
    default: null,
  },
  showAge: {
    type: Boolean,
    default: true,
  },
}, { _id: false })

/**
 * Subdocument schema for giveaway settings. The bot has the same fields.
 *
 * @typedef {Object} GiveawaySettings
 * @property {string[]} hostRoleIds - Roles that can run giveaways in Discord without Manage Server
 * @property {boolean} dmWinners - Whether winners also get a direct message
 */
const giveawaySettingsSchema = new mongoose.Schema({
  hostRoleIds: {
    type: [String],
    default: [],
  },
  dmWinners: {
    type: Boolean,
    default: false,
  },
}, { _id: false })

/**
 * Subdocument schema for live alert settings. The bot has the same fields and limits.
 * Only admins write these. What the bot finds out about a streamer is in LiveChannel.
 *
 * @typedef {Object} LiveSettings
 * @property {boolean} enabled - Whether the bot posts when a streamer goes live
 * @property {string|null} channelId - Discord channel ID where the alerts go
 * @property {string} message - The alert (supports {streamer}, {title}, {game}, {platform} and {url})
 * @property {string|null} roleId - Role to ping
 * @property {string} onEnd - Edit the alert to say the stream ended ('edit') or delete it ('delete')
 * @property {Array<{platform: string, name: string, channelId: string|null, message: string|null, roleId: string|null}>} streamers
 *   - Followed streamers. name is in the form that parseStreamer returns, and null means the setting above
 */
const liveSettingsSchema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false,
  },
  channelId: {
    type: String,
    default: null,
  },
  message: {
    type: String,
    default: '{streamer} is live on {platform}!',
    trim: true,
    maxlength: 1000,
  },
  roleId: {
    type: String,
    default: null,
  },
  onEnd: {
    type: String,
    default: 'edit',
    enum: ['edit', 'delete'],
  },
  streamers: {
    type: [
      new mongoose.Schema({
        platform: {
          type: String,
          required: true,
          enum: ['twitch', 'kick', 'youtube'],
        },
        name: {
          type: String,
          required: true,
        },
        channelId: {
          type: String,
          default: null,
        },
        message: {
          type: String,
          default: null,
          trim: true,
          maxlength: 1000,
        },
        roleId: {
          type: String,
          default: null,
        },
      }, { _id: false }),
    ],
    default: [],
  },
}, { _id: false })

/**
 * Subdocument schema for ticket settings. The bot has the same fields and limits.
 *
 * @typedef {Object} TicketSettings
 * @property {Array<{id: string, name: string, description: string, emoji: string|null, staffRoleIds: string[]}>} types
 *   - What members can open a ticket about, and who answers. id is made where the type is added
 * @property {string|null} panelChannelId - Discord channel ID where members open tickets
 * @property {string} panelTitle - Title of the message they click
 * @property {string} panelDescription - Text of that message
 * @property {string|null} transcriptChannelId - Channel where closed tickets are saved, or null to not save them
 * @property {number} maxOpenPerMember - Open tickets a member can have
 * @property {number} autoCloseDays - Days without a message before a ticket closes. 0 turns it off
 *
 * Only the bot changes these:
 * @property {number} nextNumber - Number of the next ticket
 * @property {string|null} panelMessageId - The message members click, once it is posted
 * @property {string|null} panelPostedChannelId - Where that message is
 * @property {string|null} panelProblem - Why it could not be posted
 */
const ticketSettingsSchema = new mongoose.Schema({
  types: {
    type: [
      new mongoose.Schema({
        id: {
          type: String,
          required: true,
        },
        name: {
          type: String,
          required: true,
          maxlength: 80,
        },
        description: {
          type: String,
          default: '',
          maxlength: 100,
        },
        emoji: {
          type: String,
          default: null,
        },
        staffRoleIds: {
          type: [String],
          default: [],
        },
      }, { _id: false, id: false }),
    ],
    default: [],
  },
  panelChannelId: {
    type: String,
    default: null,
  },
  panelTitle: {
    type: String,
    default: 'Need help?',
    maxlength: 100,
  },
  panelDescription: {
    type: String,
    default: 'Open a private ticket with our staff.',
    maxlength: 2000,
  },
  transcriptChannelId: {
    type: String,
    default: null,
  },
  maxOpenPerMember: {
    type: Number,
    default: 1,
    min: 1,
    max: 5,
  },
  autoCloseDays: {
    type: Number,
    default: 7,
    min: 0,
    max: 30,
  },
  nextNumber: {
    type: Number,
    default: 1,
  },
  panelMessageId: {
    type: String,
    default: null,
  },
  panelPostedChannelId: {
    type: String,
    default: null,
  },
  panelProblem: {
    type: String,
    default: null,
  },
}, { _id: false })

/**
 * Main schema for guild bot settings.
 * Stores all configuration options for a Discord guild's bot behavior.
 *
 * @typedef {Object} GuildSettingsDocument
 * @property {string} guildId - Discord guild ID (unique identifier)
 * @property {string} prefix - Command prefix for bot commands (e.g., '!', '?')
 * @property {boolean} filterProfanity - Enable profanity filtering in messages
 * @property {boolean} antiSpam - Enable anti-spam protection
 * @property {boolean} linkFilter - Filter/block links in messages
 * @property {boolean} logMembers - Log member join/leave events
 * @property {boolean} logModeration - Log moderation actions (kicks, bans, etc.)
 * @property {LogSettings} logs - Logging configuration subdocument
 * @property {WelcomeSettings} welcome - Welcome message configuration subdocument
 * @property {AutoroleSettings} autorole - Autorole configuration subdocument
 * @property {LevelingSettings} leveling - Leveling configuration subdocument
 * @property {BirthdaySettings} birthday - Birthday configuration subdocument
 * @property {GiveawaySettings} giveaway - Giveaway configuration subdocument
 * @property {LiveSettings} live - Live alert configuration subdocument
 * @property {TicketSettings} tickets - Ticket configuration subdocument
 * @property {Date} createdAt - Document creation timestamp (auto-generated)
 * @property {Date} updatedAt - Document last update timestamp (auto-generated)
 */
const guildSettingsSchema = new mongoose.Schema({
  guildId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  prefix: {
    type: String,
    default: '!'
  },
  filterProfanity: {
    type: Boolean,
    default: false
  },
  antiSpam: {
    type: Boolean,
    default: false
  },
  linkFilter: {
    type: Boolean,
    default: false
  },
  logMembers: {
    type: Boolean,
    default: false
  },
  logModeration: {
    type: Boolean,
    default: false
  },
  logs: { type: logSettingsSchema, default: () => ({}) },
  welcome: { type: welcomeSettingsSchema, default: () => ({}) },
  autorole: { type: autoroleSettingsSchema, default: () => ({}) },
  leveling: { type: levelingSettingsSchema, default: () => ({}) },
  birthday: { type: birthdaySettingsSchema, default: () => ({}) },
  giveaway: { type: giveawaySettingsSchema, default: () => ({}) },
  live: { type: liveSettingsSchema, default: () => ({}) },
  tickets: { type: ticketSettingsSchema, default: () => ({}) },
}, {
  timestamps: true
});

/**
 * Mongoose model for guild settings.
 * Provides database operations for storing and retrieving guild configuration.
 *
 * @type {mongoose.Model<GuildSettingsDocument>}
 *
 * @example
 * // Create or update guild settings
 * const settings = await GuildSettings.findOneAndUpdate(
 *   { guildId: '123456789' },
 *   { prefix: '!', filterProfanity: true },
 *   { upsert: true, new: true }
 * );
 *
 * @example
 * // Retrieve guild settings
 * const settings = await GuildSettings.findOne({ guildId: '123456789' });
 * if (!settings) {
 *   // Guild has no custom settings, use defaults
 * }
 */
const GuildSettings = mongoose.model('GuildSettings', guildSettingsSchema);

export default GuildSettings;
