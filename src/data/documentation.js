/**
 * Command categories for comprehensive documentation
 * Each category includes ID and display name
 */
export const COMMAND_CATEGORIES = [
  { id: 'all', name: 'All' },
  { id: 'utility', name: 'Utility' },
  { id: 'moderation', name: 'Moderation' },
  { id: 'admin', name: 'Admin' },
  { id: 'games', name: 'Games' },
  { id: 'pokemon', name: 'Pokemon' },
  { id: 'weather', name: 'Weather' },
  { id: 'hardware', name: 'Hardware' },
]

/**
 * Complete command documentation with detailed parameters and examples
 * Each command includes name, category, description, parameters, examples, and permissions
 * Commands with subcommands list those as parameters
 * Source of truth: the command definitions in https://github.com/destroyerdust/DestroyerBot
 */
export const COMMAND_DOCUMENTATION = [
  // Utility Commands
  {
    name: 'help',
    category: 'utility',
    description: 'Display comprehensive information about all available bot commands',
    parameters: [],
    examples: ['/help'],
  },
  {
    name: 'ping',
    category: 'utility',
    description: 'Check that the bot is awake. It answers Pong!',
    parameters: [],
    examples: ['/ping'],
  },
  {
    name: 'server-info',
    category: 'utility',
    description:
      'Display comprehensive information about this server including member count, channels, roles, and features',
    parameters: [],
    examples: ['/server-info'],
  },
  {
    name: 'user-info',
    category: 'utility',
    description: 'Display detailed information about yourself or another user',
    parameters: [
      { name: 'user', description: 'User to get info about (optional)', required: false },
    ],
    examples: ['/user-info', '/user-info @username'],
  },
  {
    name: 'avatar-info',
    category: 'utility',
    description: "Get information about a user's avatar and profile picture",
    parameters: [
      { name: 'user', description: 'User to get avatar info for (optional)', required: false },
    ],
    examples: ['/avatar-info', '/avatar-info @username'],
  },
  {
    name: 'channel-info',
    category: 'utility',
    description: 'Display information about a specific channel',
    parameters: [
      { name: 'channel', description: 'Channel to get info about (optional)', required: false },
    ],
    examples: ['/channel-info', '/channel-info #general'],
  },
  {
    name: 'role-info',
    category: 'utility',
    description: 'Get detailed information about a specific role',
    parameters: [{ name: 'role', description: 'Role to get info about', required: true }],
    examples: ['/role-info @Moderator'],
  },
  {
    name: 'role-list',
    category: 'utility',
    description: 'List all roles in the server with their permissions',
    parameters: [],
    examples: ['/role-list'],
  },
  {
    name: 'bot-stats',
    category: 'utility',
    description: 'Display bot statistics including uptime, memory usage, and server count',
    parameters: [],
    examples: ['/bot-stats'],
  },
  {
    name: 'clean',
    category: 'utility',
    description: "Delete the bot's own messages from the current channel",
    parameters: [
      {
        name: 'count',
        description: 'Number of bot messages to delete, 1 to 100 (default 10)',
        required: false,
      },
    ],
    examples: ['/clean', '/clean 25'],
    permissions: 'Manage Messages, plus an allowed role',
  },

  // Moderation Commands
  {
    name: 'kick',
    category: 'moderation',
    description: 'Pretend to kick a member. Nobody is actually removed',
    parameters: [{ name: 'target', description: 'Member to pretend to kick', required: true }],
    examples: ['/kick @user'],
    permissions: 'Server owner, or an allowed role',
  },
  {
    name: 'setnick',
    category: 'moderation',
    description: "Change a member's nickname in the server",
    parameters: [
      { name: 'user', description: 'Member whose nickname to change', required: true },
      { name: 'nickname', description: 'New nickname (leave empty to reset)', required: false },
    ],
    examples: ['/setnick @user CoolName', '/setnick @user'],
    permissions: 'Manage Nicknames, plus an allowed role',
  },

  // Admin Commands
  {
    name: 'log',
    category: 'admin',
    description: 'Choose where activity is logged and which events are included',
    parameters: [
      { name: 'channel set', description: 'Set the channel used for logging' },
      { name: 'channel status', description: 'Show the configured log channel' },
      { name: 'events enable', description: 'Start logging an event' },
      { name: 'events disable', description: 'Stop logging an event' },
      { name: 'events status', description: 'Show which events are logged' },
      { name: 'test', description: 'Send a test log' },
    ],
    examples: ['/log channel set #mod-logs', '/log events status', '/log test'],
    permissions: 'Manage Server permission',
  },
  {
    name: 'permission',
    category: 'admin',
    description: 'Choose which roles can use a command',
    parameters: [
      { name: 'list', description: 'List all command role permissions for this server' },
      { name: 'set', description: 'Allow a role to use a command' },
      { name: 'remove', description: 'Remove a role from a command' },
      { name: 'reset', description: 'Reset all command role permissions to defaults' },
    ],
    examples: ['/permission set clean @Moderator', '/permission list'],
    permissions: 'Manage Server permission',
  },
  {
    name: 'togglecommand',
    category: 'admin',
    description: 'Switch a command on or off for this server',
    parameters: [
      { name: 'enable', description: 'Enable a command' },
      { name: 'disable', description: 'Disable a command' },
      { name: 'status', description: 'Check whether a command is enabled' },
    ],
    examples: ['/togglecommand disable weather', '/togglecommand status weather'],
    permissions: 'Manage Server permission',
  },
  {
    name: 'welcome',
    category: 'admin',
    description: 'Set up the message new members get when they join',
    parameters: [
      { name: 'channel set', description: 'Set the welcome channel' },
      { name: 'channel status', description: 'Show the configured welcome channel' },
      {
        name: 'message set',
        description: 'Set the message. Fills in {user}, {username} and {guild}',
      },
      { name: 'message show', description: 'Show the current welcome message' },
      { name: 'toggle', description: 'Turn welcome messages on or off' },
      { name: 'status', description: 'Show the whole welcome setup' },
      { name: 'test', description: 'Send a test welcome' },
    ],
    examples: ['/welcome channel set #welcome', '/welcome message set Welcome {user} to {guild}'],
    permissions: 'Manage Server permission',
  },

  // Games Commands
  {
    name: 'rio',
    category: 'games',
    description: 'Get World of Warcraft character and guild information from Raider.IO',
    parameters: [
      { name: 'character', description: 'Mythic+ scores and gear, by realm, name and region' },
      { name: 'guild', description: 'Raid progress and rankings, by realm, name and region' },
      { name: 'affixes', description: "This week's Mythic+ dungeon affixes" },
    ],
    examples: ['/rio character Area 52 Rook', '/rio affixes'],
  },
  {
    name: 'wow',
    category: 'games',
    description: 'Check World of Warcraft realm status and WoW Token prices',
    parameters: [
      { name: 'realm', description: 'Realm status and connected realms' },
      { name: 'token', description: 'Current WoW Token price, by region and game version' },
    ],
    examples: ['/wow realm Illidan', '/wow token'],
  },
  {
    name: 'archidekt',
    category: 'games',
    description: 'Look up Archidekt decks and search them for cards',
    parameters: [
      { name: 'deck', description: 'Get a quick summary of a deck' },
      { name: 'search', description: 'Search for a card in a deck' },
      { name: 'link', description: 'Link a deck to your Discord user, with an optional alias' },
      { name: 'unlink', description: 'Remove a linked deck' },
      { name: 'default', description: 'Show or set your default deck' },
      { name: 'list', description: 'List your linked decks' },
    ],
    examples: ['/archidekt search Sol Ring', '/archidekt list'],
  },
  {
    name: 'roll',
    category: 'games',
    description: 'Roll up to ten dice at once',
    parameters: [
      {
        name: 'size',
        description: 'd4, d6, d8, d10, d12, d20 or d100 (default d6)',
        required: false,
      },
      { name: 'count', description: 'Number of dice, 1 to 10 (default 1)', required: false },
    ],
    examples: ['/roll', '/roll d20 2'],
  },

  // Pokemon Commands
  {
    name: 'pokemon',
    category: 'pokemon',
    description: 'Search Pokemon Trading Card Game cards, sets and series',
    parameters: [
      { name: 'search', description: 'Find a card by name' },
      { name: 'random', description: 'Get a random card' },
      { name: 'latest', description: 'Show the most recent set' },
      { name: 'series', description: 'Get information about a series' },
    ],
    examples: ['/pokemon search Charizard', '/pokemon latest'],
  },

  // Weather Commands
  {
    name: 'weather',
    category: 'weather',
    description: 'Get current weather conditions for any location worldwide',
    parameters: [
      {
        name: 'location',
        description: 'City name (e.g., "New York" or "London, UK")',
        required: true,
      },
      {
        name: 'units',
        description: 'Celsius, Fahrenheit or Canadian (default Fahrenheit)',
        required: false,
      },
    ],
    examples: ['/weather New York', '/weather "London, UK" units Celsius'],
  },

  // Hardware Commands
  {
    name: '3d-print-status',
    category: 'hardware',
    description: 'Check the status of 3D printers (bot owner only)',
    parameters: [],
    examples: ['/3d-print-status'],
    permissions: 'Bot Owner only',
  },
]
