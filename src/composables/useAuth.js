import { ref, computed, onMounted } from 'vue'
import Cookies from 'js-cookie'

/**
 * Composable for Discord authentication management
 * Handles user session, login URL, and avatar computation
 * @returns {Object} Authentication state and methods
 */
export function useAuth() {
  const user = ref(null)
  const loading = ref(true)

  /** Server endpoint that starts the Discord login */
  const discordAuthUrl = '/api/auth/login'

  /**
   * Computes user avatar URL from Discord CDN
   * Falls back to default Discord avatar if user has no custom avatar
   * @returns {string} Avatar URL
   */
  const userAvatar = computed(() => {
    if (!user.value) return ''

    if (user.value.avatar) {
      return `https://cdn.discordapp.com/avatars/${user.value.id}/${user.value.avatar}.png?size=256`
    }

    // Default Discord avatar based on discriminator
    const discriminator = user.value.discriminator || '0'
    return `https://cdn.discordapp.com/embed/avatars/${parseInt(discriminator) % 5}.png`
  })

  /**
   * Loads user from cookie on mount
   */
  const loadUserFromCookie = () => {
    const userCookie = Cookies.get('discord_user')
    if (userCookie) {
      try {
        user.value = JSON.parse(decodeURIComponent(userCookie))
      } catch (e) {
        console.error('Failed to parse user cookie:', e)
        user.value = null
      }
    }
    loading.value = false
  }

  /**
   * Logs out user by redirecting to logout endpoint
   */
  const logout = () => {
    window.location.href = '/api/auth/logout'
  }

  /**
   * Check if user is authenticated
   * @returns {boolean} True if user is logged in
   */
  const isAuthenticated = computed(() => !!user.value)

  return {
    user,
    loading,
    discordAuthUrl,
    userAvatar,
    isAuthenticated,
    loadUserFromCookie,
    logout,
  }
}
