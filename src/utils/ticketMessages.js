/** Writes a ticket number like the bot, such as "#0042" */
export const formatNumber = number => `#${String(number).padStart(4, '0')}`

/**
 * Puts a fresh load of the last messages together with the ones on screen
 * @param {{messages: {id: string}[], hasOlder: boolean}|null} shown - What is on screen, the oldest first
 * @param {{messages: {id: string}[], hasOlder: boolean}} latest - The last messages, as Discord has
 *   them now. Edited and deleted ones change on screen too
 * @returns {{messages: Object[], hasOlder: boolean}} What to show. Older messages that were loaded
 *   stay, except after a long break, because some between them and the new ones would be missing
 */
export function mergeMessages(shown, latest) {
  const newest = shown?.messages.at(-1)
  const [first] = latest.messages
  if (!newest || !first || !latest.hasOlder || BigInt(newest.id) < BigInt(first.id)) return latest
  const older = shown.messages.filter(({ id }) => BigInt(id) < BigInt(first.id))
  return {
    messages: [...older, ...latest.messages],
    hasOlder: older.length > 0 ? shown.hasOlder : latest.hasOlder,
  }
}
