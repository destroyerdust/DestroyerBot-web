/**
 * @param {string} time - As the API sends it
 * @returns {string} In the user's timezone, such as "Dec 31, 2026, 10:00 AM"
 */
export const formatTime = time =>
  new Date(time).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
