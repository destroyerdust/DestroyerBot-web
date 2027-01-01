import { nextTick } from 'vue'

/**
 * Changes what is on screen without losing the keyboard focus, which would jump to the top of the page
 * @param {() => HTMLElement|null} getArea - Only focus in this area is kept
 * @param {() => HTMLElement|null} getFallback - Gets the focus when the focused element is gone
 * @param {() => void} change
 */
export async function keepFocus(getArea, getFallback, change) {
  const focused = getArea()?.contains(document.activeElement) ? document.activeElement : null
  change()
  await nextTick()
  // Moving an element in a list also takes its focus away
  if (!focused || document.activeElement !== document.body) return
  const target = focused.isConnected ? focused : getFallback()
  target?.focus({ preventScroll: true })
}
