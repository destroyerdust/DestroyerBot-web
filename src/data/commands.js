/**
 * Command categories for CommandShowcase component
 * Each category has an ID, display name, and emoji icon
 */
export const COMMAND_CATEGORIES = [
  { id: 'utility', name: 'Utility', icon: '⚡' },
  { id: 'gaming', name: 'Gaming', icon: '🎮' },
  { id: 'moderation', name: 'Administrator', icon: '👑' },
]

/**
 * Complete list of bot commands for showcase
 * Each command includes category, name, description, and example usage
 */
export const COMMAND_LIST = [
  {
    category: 'utility',
    command: '/ping',
    description:
      "Check the bot's response time and latency. Replies with 'Pong!' to confirm the bot is online and responsive.",
    example: '/ping',
  },
  {
    category: 'utility',
    command: '/user-info',
    description:
      'Display detailed information about yourself including join date, roles, and account creation date.',
    example: '/user-info',
  },
  {
    category: 'utility',
    command: '/server',
    description:
      'Display comprehensive server information including member count, channel count, server creation date, and more.',
    example: '/server',
  },
  {
    category: 'utility',
    command: '/weather <location>',
    description:
      'Get current weather conditions for any location worldwide. Supports optional temperature units (Celsius, Fahrenheit, Canadian). Uses Pirate Weather API with government data.',
    example: '/weather New York',
  },
  {
    category: 'utility',
    command: '/rank [user]',
    description: 'See your level, XP and position in the server, or those of another member.',
    example: '/rank @username',
  },
  {
    category: 'utility',
    command: '/leaderboard [page]',
    description: 'See the members with the most XP, ten per page.',
    example: '/leaderboard',
  },
  {
    category: 'utility',
    command: '/birthday set <month> <day> [year]',
    description:
      'Save your birthday, and the bot congratulates you on the day. You choose whether others see your age.',
    example: '/birthday set June 15',
  },
  {
    category: 'gaming',
    command: '/rio character <name> realm <realm>',
    description:
      'Fetch detailed Raider IO World of Warcraft character information including Mythic+ scores and raid progress.',
    example: '/rio character Arthas realm Tichondrius',
  },
  {
    category: 'gaming',
    command: '/rio guild <name> realm <realm>',
    description: 'Get comprehensive Raider IO guild information and rankings for your WoW guild.',
    example: '/rio guild MyGuild realm Tichondrius',
  },
  {
    category: 'gaming',
    command: '/pokemon search <query>',
    description:
      'Search the Pokemon Trading Card Game database by card name. Shows card images, stats, types, prices, and more.',
    example: '/pokemon search Charizard',
  },
  {
    category: 'gaming',
    command: '/pokemon random',
    description:
      'Get a random Pokemon card from the TCG database. Great for discovering new cards!',
    example: '/pokemon random',
  },
  {
    category: 'moderation',
    command: '/kick <member>',
    description:
      'Select a member and kick them from the server. This is a demo command for moderation purposes.',
    example: '/kick @username',
  },
  {
    category: 'moderation',
    command: '/autorole add <role>',
    description:
      'Give new members or bots a role when they join. Supports rules screening, a delay and restoring old roles. Requires Manage Server permission.',
    example: '/autorole add @Member',
  },
  {
    category: 'moderation',
    command: '/rolemenu create <title>',
    description:
      'Post a message with buttons or a dropdown, so members can pick their own roles. Requires Manage Roles permission.',
    example: '/rolemenu create Pick your games',
  },
  {
    category: 'moderation',
    command: '/leveling toggle <enabled>',
    description:
      'Let members earn XP, levels and roles by chatting. Set the amounts, level-up messages, exclusions and role rewards. Requires Manage Server permission.',
    example: '/leveling toggle true',
  },
  {
    category: 'moderation',
    command: '/xp add <user> <amount> [unit]',
    description:
      "Add, remove or set a member's XP or levels, or reset one member or the whole server. Requires Manage Server permission.",
    example: '/xp add @username 500',
  },
  {
    category: 'moderation',
    command: '/birthday-admin toggle <enabled>',
    description:
      'Post the birthdays of members. Set the channel, message, time and an optional role for 24 hours. Requires Manage Server permission.',
    example: '/birthday-admin toggle true',
  },
  {
    category: 'moderation',
    command: '/giveaway start <prize> <duration>',
    description:
      'Post a giveaway with an Enter button. The bot picks random winners when time runs out. Requires Manage Server permission or a host role.',
    example: '/giveaway start Steam key 2d 6h',
  },
  {
    category: 'moderation',
    command: '/giveaway-settings host-role <action> <role>',
    description:
      'Choose which roles can run giveaways, and whether winners also get a direct message. Requires Manage Server permission.',
    example: '/giveaway-settings host-role add @Events',
  },
  {
    category: 'moderation',
    command: '/live add <platform> <name>',
    description:
      'Post in a channel when a streamer goes live on Twitch, Kick or YouTube. Requires Manage Server permission.',
    example: '/live add Twitch SomeStreamer',
  },
  {
    category: 'moderation',
    command: '/ticket close [reason]',
    description:
      'Close a private ticket and save its transcript. Staff can also claim and reopen tickets, and add or remove people.',
    example: '/ticket close Solved',
  },
  {
    category: 'moderation',
    command: '/ticket-settings type-add <name> <staff-role>',
    description:
      'Let members open private tickets with a button. Choose the types, who answers them and where transcripts go. Requires Manage Server permission.',
    example: '/ticket-settings type-add Support @Helpers',
  },
  {
    category: 'moderation',
    command: '/setcommandrole <command> <role>',
    description:
      'Assign a role to a command for permission control. Requires Manage Server permission. Part of the role-based permission system.',
    example: '/setcommandrole ping @Moderator',
  },
  {
    category: 'moderation',
    command: '/listpermissions',
    description:
      'View all configured command permissions for the server. Shows which roles can use which commands.',
    example: '/listpermissions',
  },
]
