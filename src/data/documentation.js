/**
 * Command categories for comprehensive documentation
 * Each category includes ID and display name
 */
export const COMMAND_CATEGORIES = [
  { id: 'all', name: 'All' },
  { id: 'server', name: 'Server info' },
  { id: 'management', name: 'Management' },
  { id: 'games', name: 'Games' },
  { id: 'utility', name: 'Utility' },
]

/**
 * Complete command documentation with detailed parameters and examples
 * Each command includes name, category, subcategory, description, parameters, examples, and permissions
 * Keep commands of one subcategory next to each other, the page starts a heading when it changes
 * Commands with subcommands list those as parameters
 * /3d-print-status is left out on purpose, it only works for the bot owner
 * Source of truth: the command definitions in https://github.com/destroyerdust/DestroyerBot
 */
export const COMMAND_DOCUMENTATION = [
  // Server info: Server and channels
  {
    name: 'server-info',
    category: 'server',
    subcategory: 'Server and channels',
    description:
      'Display comprehensive information about this server including member count, channels, roles, and features',
    parameters: [],
    examples: ['/server-info'],
  },
  {
    name: 'channel-info',
    category: 'server',
    subcategory: 'Server and channels',
    description: 'Display information about a specific channel',
    parameters: [
      { name: 'channel', description: 'Channel to get info about (optional)', required: false },
    ],
    examples: ['/channel-info', '/channel-info #general'],
  },

  // Server info: Members
  {
    name: 'user-info',
    category: 'server',
    subcategory: 'Members',
    description: 'Display detailed information about yourself or another user',
    parameters: [
      { name: 'user', description: 'User to get info about (optional)', required: false },
    ],
    examples: ['/user-info', '/user-info @username'],
  },
  {
    name: 'avatar-info',
    category: 'server',
    subcategory: 'Members',
    description: "Get information about a user's avatar and profile picture",
    parameters: [
      { name: 'user', description: 'User to get avatar info for (optional)', required: false },
    ],
    examples: ['/avatar-info', '/avatar-info @username'],
  },

  // Server info: Roles
  {
    name: 'role-info',
    category: 'server',
    subcategory: 'Roles',
    description: 'Get detailed information about a specific role',
    parameters: [{ name: 'role', description: 'Role to get info about', required: true }],
    examples: ['/role-info @Moderator'],
  },
  {
    name: 'role-list',
    category: 'server',
    subcategory: 'Roles',
    description: 'List all roles in the server with their permissions',
    parameters: [],
    examples: ['/role-list'],
  },

  // Management: Members and messages
  {
    name: 'kick',
    category: 'management',
    subcategory: 'Members and messages',
    description: 'Pretend to kick a member. Nobody is actually removed',
    parameters: [{ name: 'target', description: 'Member to pretend to kick', required: true }],
    examples: ['/kick @user'],
    permissions: 'Server owner, or an allowed role',
  },
  {
    name: 'setnick',
    category: 'management',
    subcategory: 'Members and messages',
    description: "Change a member's nickname in the server",
    parameters: [
      { name: 'user', description: 'Member whose nickname to change', required: true },
      { name: 'nickname', description: 'New nickname (leave empty to reset)', required: false },
    ],
    examples: ['/setnick @user CoolName', '/setnick @user'],
    permissions: 'Manage Nicknames, plus an allowed role',
  },
  {
    name: 'clean',
    category: 'management',
    subcategory: 'Members and messages',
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

  // Management: Logs and welcome
  {
    name: 'log',
    category: 'management',
    subcategory: 'Logs and welcome',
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
    name: 'welcome',
    category: 'management',
    subcategory: 'Logs and welcome',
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
  {
    name: 'autorole',
    category: 'management',
    subcategory: 'Logs and welcome',
    description: 'Give new members and bots roles when they join',
    parameters: [
      { name: 'status', description: 'Show every setting and any problems' },
      { name: 'toggle', description: 'Turn autorole on or off' },
      { name: 'add', description: 'Add a role for members or bots, up to 5 each' },
      { name: 'remove', description: 'Stop giving out a role' },
      { name: 'delay', description: 'Wait up to 7 days before giving members their roles' },
      { name: 'restore', description: 'Give returning members their old roles back' },
    ],
    examples: ['/autorole add @Member', '/autorole delay 10', '/autorole toggle true'],
    permissions: 'Manage Server permission',
  },
  {
    name: 'rolemenu',
    category: 'management',
    subcategory: 'Logs and welcome',
    description: 'Post menus where members pick their own roles',
    parameters: [
      { name: 'create', description: 'Make a draft menu with buttons or a dropdown, up to 25' },
      { name: 'add-role', description: 'Add a role with a label and emoji, up to 25 per menu' },
      { name: 'remove-role', description: 'Take a role out of a menu' },
      { name: 'edit', description: 'Change the text, style, mode or required role' },
      { name: 'post', description: 'Post a menu, or move it to another channel' },
      { name: 'list', description: 'Show every menu with a link to its post' },
      { name: 'delete', description: 'Delete a menu and its post' },
    ],
    examples: [
      '/rolemenu create Pick your games',
      '/rolemenu add-role Pick your games @Chess',
      '/rolemenu post Pick your games #roles',
    ],
    permissions: 'Manage Roles permission',
  },

  {
    name: 'rank',
    category: 'management',
    subcategory: 'Leveling',
    description: 'Show the level, XP and server position of a member',
    parameters: [
      { name: 'user', description: 'Member to look up (default yourself)', required: false },
    ],
    examples: ['/rank', '/rank @username'],
  },
  {
    name: 'leaderboard',
    category: 'management',
    subcategory: 'Leveling',
    description: 'List the members with the most XP, ten per page',
    parameters: [{ name: 'page', description: 'Page to show (default 1)', required: false }],
    examples: ['/leaderboard', '/leaderboard 2'],
  },
  {
    name: 'leveling',
    category: 'management',
    subcategory: 'Leveling',
    description: 'Let members earn XP, levels and roles by chatting',
    parameters: [
      { name: 'status', description: 'Show every setting and any problems' },
      { name: 'toggle', description: 'Turn leveling on or off' },
      { name: 'xp', description: 'Set the XP per message, 1 to 1000, and the cooldown in seconds' },
      { name: 'announce', description: 'Choose where level-up messages go, or turn them off' },
      {
        name: 'message',
        description: 'Set the level-up text. Fills in {user}, {username}, {guild} and {level}',
      },
      { name: 'exclude-channel', description: 'Add or remove a channel that earns no XP' },
      { name: 'exclude-role', description: 'Add or remove a role that earns no XP' },
      { name: 'reward-set', description: 'Give a role at a level, up to 25 rewards' },
      { name: 'reward-remove', description: 'Stop giving a role at a level' },
      { name: 'reward-mode', description: 'Keep earlier reward roles, or only the highest' },
      { name: 'max-level', description: 'Set the highest level managers can give, 1 to 838' },
    ],
    examples: ['/leveling toggle true', '/leveling xp 15 25 60', '/leveling reward-set 5 @Regular'],
    permissions: 'Manage Server permission',
  },
  {
    name: 'xp',
    category: 'management',
    subcategory: 'Leveling',
    description: "Change members' XP or levels, or delete their XP",
    parameters: [
      { name: 'add', description: 'Give a member XP or levels' },
      { name: 'remove', description: 'Take XP or levels from a member' },
      { name: 'set', description: "Set a member's XP or level to an exact amount" },
      {
        name: 'unit',
        description: 'XP (default) or Levels, for add, remove and set',
        required: false,
      },
      { name: 'reset', description: 'Delete the XP of one member, or of the whole server' },
    ],
    examples: ['/xp add @username 500', '/xp set @username 10 Levels', '/xp reset @username'],
    permissions: 'Manage Server permission',
  },

  // Management: Birthdays
  {
    name: 'birthday',
    category: 'management',
    subcategory: 'Birthdays',
    description: 'Save your birthday, and see when others have theirs',
    parameters: [
      { name: 'set', description: 'Save your birthday. The year is optional' },
      { name: 'remove', description: 'Delete your birthday' },
      { name: 'show', description: 'Show a birthday (default yours)' },
      { name: 'upcoming', description: 'List the next 10 birthdays' },
      { name: 'privacy', description: 'Show your age, or hide from show and upcoming' },
    ],
    examples: ['/birthday set June 15', '/birthday show @username', '/birthday upcoming'],
  },
  {
    name: 'birthday-admin',
    category: 'management',
    subcategory: 'Birthdays',
    description: 'Choose how the bot celebrates birthdays',
    parameters: [
      { name: 'status', description: 'Show every setting and any problems' },
      { name: 'toggle', description: 'Turn birthday posts on or off' },
      { name: 'channel', description: 'Choose where posts go' },
      { name: 'message', description: 'Set the text. Fills in {users} and {guild}' },
      { name: 'time', description: 'Set the hour, 0 to 23, and the timezone' },
      { name: 'role', description: 'Give a role for 24 hours, or leave it empty to turn this off' },
      { name: 'show-age', description: 'Allow or block ages in this server' },
      { name: 'set', description: "Set a member's birthday" },
      { name: 'remove', description: "Delete a member's birthday" },
      { name: 'test', description: 'Send a sample post that pings nobody' },
    ],
    examples: [
      '/birthday-admin channel #birthdays',
      '/birthday-admin toggle true',
      '/birthday-admin time 9 America/New_York',
    ],
    permissions: 'Manage Server permission',
  },

  // Management: Giveaways
  {
    name: 'giveaway',
    category: 'management',
    subcategory: 'Giveaways',
    description: 'Run giveaways that members enter with a button',
    parameters: [
      {
        name: 'start',
        description:
          'Post a giveaway for 1 minute to 60 days, with up to 20 winners and entry rules',
      },
      { name: 'end', description: 'End a giveaway now and pick winners' },
      { name: 'cancel', description: 'End a giveaway with no winners' },
      { name: 'reroll', description: 'Replace one winner, or all of them' },
      { name: 'list', description: 'List active giveaways with links and end times' },
    ],
    examples: [
      '/giveaway start Steam key 2d 6h',
      '/giveaway end Steam key',
      '/giveaway reroll Steam key @username',
    ],
    permissions: 'Manage Server permission or a host role',
  },
  {
    name: 'giveaway-settings',
    category: 'management',
    subcategory: 'Giveaways',
    description: 'Choose who can run giveaways and how winners hear about it',
    parameters: [
      { name: 'status', description: 'Show every setting' },
      { name: 'host-role', description: 'Add or remove a role that can run giveaways' },
      { name: 'dm-winners', description: 'Turn direct messages to winners on or off' },
    ],
    examples: ['/giveaway-settings host-role add @Events', '/giveaway-settings dm-winners true'],
    permissions: 'Manage Server permission',
  },

  // Management: Live alerts
  {
    name: 'live',
    category: 'management',
    subcategory: 'Live alerts',
    description: 'Post in a channel when a streamer goes live on Twitch, Kick or YouTube',
    parameters: [
      {
        name: 'add',
        description:
          'Follow a streamer by name or link, with their own channel, message or role if you like. Up to 25 per server',
      },
      { name: 'edit', description: "Change a streamer's channel, message or role" },
      { name: 'remove', description: 'Stop following a streamer' },
      { name: 'list', description: 'List the streamers and who is live now' },
      { name: 'toggle', description: 'Turn all alerts on or off' },
      { name: 'channel', description: 'Set the channel for alerts' },
      {
        name: 'message',
        description: 'Set the text. Fills in {streamer}, {title}, {game}, {platform} and {url}',
      },
      { name: 'role', description: 'Set the role to ping, or leave it empty to ping nobody' },
      {
        name: 'on-end',
        description: 'Change or delete the alert when the stream ends',
      },
      { name: 'status', description: 'Show every setting and any problem' },
      { name: 'test', description: 'Send a sample alert that pings nobody' },
    ],
    examples: [
      '/live add Twitch SomeStreamer',
      '/live channel #streams',
      '/live message {streamer} is playing {game}!',
    ],
    permissions: 'Manage Server permission',
  },

  // Management: Tickets
  {
    name: 'ticket',
    category: 'management',
    subcategory: 'Tickets',
    description: 'Work on private tickets between members and staff',
    parameters: [
      { name: 'close', description: 'Close this ticket and save its transcript' },
      { name: 'claim', description: 'Show that you are handling this ticket' },
      { name: 'unclaim', description: 'Leave this ticket to other staff' },
      { name: 'reopen', description: 'Open a closed ticket again' },
      { name: 'add', description: 'Let someone else see and write in this ticket' },
      { name: 'remove', description: 'Take someone out of this ticket' },
      { name: 'list', description: 'List the tickets that you can answer' },
    ],
    examples: ['/ticket close Solved', '/ticket add @username', '/ticket list closed'],
    permissions: 'Manage Server permission or a staff role. Members can close their own',
  },
  {
    name: 'ticket-settings',
    category: 'management',
    subcategory: 'Tickets',
    description: 'Choose ticket types, who answers them and where members open them',
    parameters: [
      { name: 'status', description: 'Show every setting and any problem' },
      { name: 'type-add', description: 'Add a ticket type with a staff role. Up to 10 per server' },
      { name: 'type-edit', description: "Change a type's name, description or emoji" },
      { name: 'type-remove', description: 'Remove a type. Its open tickets stay open' },
      { name: 'staff-role', description: 'Add or remove a role that answers a type' },
      { name: 'panel', description: 'Post or move the message that members click' },
      {
        name: 'transcripts',
        description: 'Set the channel for transcripts, or leave it empty to save none',
      },
      { name: 'limit', description: 'Set how many open tickets a member can have, from 1 to 5' },
      {
        name: 'auto-close',
        description: 'Close tickets after 1 to 30 days without a message. 0 turns it off',
      },
    ],
    examples: [
      '/ticket-settings type-add Support @Helpers',
      '/ticket-settings transcripts #staff-log',
      '/ticket-settings panel #support',
    ],
    permissions: 'Manage Server permission',
  },

  // Management: Command access
  {
    name: 'permission',
    category: 'management',
    subcategory: 'Command access',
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
    category: 'management',
    subcategory: 'Command access',
    description: 'Switch a command on or off for this server',
    parameters: [
      { name: 'enable', description: 'Enable a command' },
      { name: 'disable', description: 'Disable a command' },
      { name: 'status', description: 'Check whether a command is enabled' },
    ],
    examples: ['/togglecommand disable weather', '/togglecommand status weather'],
    permissions: 'Manage Server permission',
  },

  // Games: World of Warcraft
  {
    name: 'rio',
    category: 'games',
    subcategory: 'World of Warcraft',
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
    subcategory: 'World of Warcraft',
    description: 'Check World of Warcraft realm status and WoW Token prices',
    parameters: [
      { name: 'realm', description: 'Realm status and connected realms' },
      { name: 'token', description: 'Current WoW Token price, by region and game version' },
    ],
    examples: ['/wow realm Illidan', '/wow token'],
  },

  // Games: Cards and dice
  {
    name: 'pokemon',
    category: 'games',
    subcategory: 'Cards and dice',
    description: 'Search Pokemon Trading Card Game cards, sets and series',
    parameters: [
      { name: 'search', description: 'Find a card by name' },
      { name: 'random', description: 'Get a random card' },
      { name: 'latest', description: 'Show the most recent set' },
      { name: 'series', description: 'Get information about a series' },
    ],
    examples: ['/pokemon search Charizard', '/pokemon latest'],
  },
  {
    name: 'archidekt',
    category: 'games',
    subcategory: 'Cards and dice',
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
    subcategory: 'Cards and dice',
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

  // Utility: Bot
  {
    name: 'help',
    category: 'utility',
    subcategory: 'Bot',
    description: 'Display comprehensive information about all available bot commands',
    parameters: [],
    examples: ['/help'],
  },
  {
    name: 'ping',
    category: 'utility',
    subcategory: 'Bot',
    description: 'Check that the bot is awake. It answers Pong!',
    parameters: [],
    examples: ['/ping'],
  },
  {
    name: 'bot-stats',
    category: 'utility',
    subcategory: 'Bot',
    description: 'Display bot statistics including uptime, memory usage, and server count',
    parameters: [],
    examples: ['/bot-stats'],
  },

  // Utility: Weather
  {
    name: 'weather',
    category: 'utility',
    subcategory: 'Weather',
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
]
