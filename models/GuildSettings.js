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

const atMost25 = {
  validator: list => list.length <= 25,
  message: 'At most 25 entries are allowed',
}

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
    minlength: 1,
    maxlength: 2000,
  },
  excludedChannelIds: {
    type: [String],
    default: [],
    validate: atMost25,
  },
  excludedRoleIds: {
    type: [String],
    default: [],
    validate: atMost25,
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
    validate: atMost25,
  },
  rewardMode: {
    type: String,
    default: 'keepAll',
    enum: ['keepAll', 'highestOnly'],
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
