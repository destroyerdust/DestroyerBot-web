import { onBeforeUnmount, onMounted } from 'vue'

/**
 * Loads something when the page opens and again after a while, as long as the page is in view
 * @param {(isCurrent: () => boolean) => Promise<number|null>} load - Returns how many milliseconds
 *   to wait before the next load, or null to stop. Once isCurrent() is false, its answer is out of
 *   date and must not be used
 * @returns {{reload: () => Promise<void>}} reload loads now, and drops a load that still runs. It does
 *   nothing once the page is closed
 */
export function usePolling(load) {
  let timer = null
  let latestLoad = 0
  let isOpen = false

  const stop = () => {
    clearTimeout(timer)
    latestLoad++
  }

  const reload = async () => {
    stop()
    if (!isOpen) return
    const thisLoad = latestLoad
    const isCurrent = () => thisLoad === latestLoad
    const delay = await load(isCurrent)
    if (delay && isCurrent() && !document.hidden) timer = setTimeout(reload, delay)
  }

  const loadWhenVisible = () => {
    if (document.hidden) stop()
    else reload()
  }

  onMounted(() => {
    isOpen = true
    document.addEventListener('visibilitychange', loadWhenVisible)
    reload()
  })

  onBeforeUnmount(() => {
    isOpen = false
    document.removeEventListener('visibilitychange', loadWhenVisible)
    stop()
  })

  return { reload }
}
