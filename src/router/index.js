import { createRouter, createWebHistory } from 'vue-router'
import Cookies from 'js-cookie'

// Lazy load components for better performance
const Home = () => import('../views/HomeView.vue')
const Dashboard = () => import('../views/DashboardView.vue')
const GuildSettings = () => import('../views/GuildSettingsView.vue')
const GuildLeaderboard = () => import('../views/GuildLeaderboardView.vue')
const GuildTickets = () => import('../views/GuildTicketsView.vue')
const Terms = () => import('../views/TermsView.vue')
const Privacy = () => import('../views/PrivacyView.vue')

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home,
    meta: {
      title: 'DestroyerBot - Discord Moderation Bot',
      requiresAuth: false,
    },
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: Dashboard,
    meta: {
      title: 'Dashboard - DestroyerBot',
      requiresAuth: true,
    },
  },
  {
    path: '/guild/:id',
    name: 'GuildSettings',
    component: GuildSettings,
    meta: {
      title: 'Server settings - DestroyerBot',
      requiresAuth: true,
    },
  },
  {
    path: '/guild/:id/leaderboard',
    name: 'GuildLeaderboard',
    component: GuildLeaderboard,
    meta: {
      title: 'Leaderboard - DestroyerBot',
      requiresAuth: true,
    },
  },
  {
    path: '/guild/:id/tickets',
    name: 'GuildTickets',
    component: GuildTickets,
    meta: {
      title: 'Tickets - DestroyerBot',
      requiresAuth: true,
    },
  },
  {
    path: '/terms',
    name: 'Terms',
    component: Terms,
    meta: {
      title: 'Terms of service - DestroyerBot',
      requiresAuth: false,
    },
  },
  {
    path: '/privacy',
    name: 'Privacy',
    component: Privacy,
    meta: {
      title: 'Privacy policy - DestroyerBot',
      requiresAuth: false,
    },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    // The browser scrolls to #commands itself
    if (to.hash && !savedPosition) return false
    return { top: 0, ...savedPosition, behavior: 'instant' }
  },
})

// Global navigation guard for authentication and page titles
router.beforeEach((to, from, next) => {
  // Update page title
  document.title = to.meta.title || 'DestroyerBot'

  // Check authentication for protected routes
  if (to.meta.requiresAuth) {
    const userCookie = Cookies.get('discord_user')
    if (!userCookie) {
      // Redirect to home if not authenticated
      next({ name: 'Home' })
      return
    }
  }

  next()
})

export default router
