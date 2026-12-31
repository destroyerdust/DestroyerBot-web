/** Lists compare the same in any order. */
const comparable = value =>
  JSON.stringify(Array.isArray(value) ? value.map(item => JSON.stringify(item)).sort() : value)

/**
 * Picks the fields of `current` whose value differs from the one in `saved`.
 *
 * @param {Object} saved - Settings as last loaded or saved
 * @param {Object} current - Settings as they are on the page
 * @returns {Object} The changed fields with their current values
 */
export const changedFields = (saved, current) =>
  Object.fromEntries(
    Object.entries(current).filter(([key, value]) => comparable(value) !== comparable(saved[key]))
  )
