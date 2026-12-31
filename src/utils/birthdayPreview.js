/**
 * Writes a birthday post for two sample members, the way the bot does.
 *
 * @param {{message: string, showAge: boolean}} settings - Birthday settings
 * @param {string} guildName - Name of the server
 * @returns {string} The post
 */
export function previewBirthday({ message, showAge }, guildName) {
  const template = message.includes('{users}') ? message : `${message}\n{users}`
  const values = { users: `@Alex${showAge ? ' (25)' : ''} and @Sam`, guild: guildName }
  return template.replace(/\{(users|guild)\}/g, (_, key) => values[key])
}
