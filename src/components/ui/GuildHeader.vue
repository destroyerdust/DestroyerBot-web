<template>
  <div>
    <RouterLink
      to="/dashboard"
      class="inline-flex items-center gap-2 text-sm text-soft transition-colors hover:text-ink"
    >
      <AppIcon name="arrow-left" />
      Servers
    </RouterLink>

    <template v-if="guild">
      <div class="flex items-center gap-4 pt-6 pb-6">
        <GuildIcon :guild="{ ...guild, id: guildId }" class="size-14 text-xl" />
        <div class="min-w-0">
          <h1 class="truncate text-3xl font-medium">{{ guild.name }}</h1>
          <p class="mt-1 text-sm text-soft">
            {{ guild.owner ? 'Owner' : ticketsOnly ? 'Ticket staff' : 'Manager' }}
            <span class="ml-2 text-xs text-faint"
              >Server ID <span class="ml-1 font-mono">{{ guildId }}</span></span
            >
          </p>
        </div>
      </div>
      <nav aria-label="Server pages" class="flex gap-6">
        <RouterLink
          v-for="{ name, path } in ticketsOnly ? [TICKETS] : [...PAGES, TICKETS]"
          :key="name"
          :to="`/guild/${guildId}${path}`"
          class="border-b-2 border-transparent pb-3 text-sm text-soft transition-colors hover:text-ink"
          exact-active-class="border-ink! text-ink!"
        >
          {{ name }}
        </RouterLink>
      </nav>
    </template>
  </div>
</template>

<script setup>
/**
 * GuildHeader component
 * Top of every page of a server: the way back, the server's name and links to its pages
 *
 * @example
 * <GuildHeader :guild-id="guildId" :guild="guild" />
 */
import AppIcon from '@/components/ui/AppIcon.vue'
import GuildIcon from '@/components/ui/GuildIcon.vue'

const PAGES = [
  { name: 'Settings', path: '' },
  { name: 'Leaderboard', path: '/leaderboard' },
]
const TICKETS = { name: 'Tickets', path: '/tickets' }

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} guildId - Server ID
 * @property {{name: string, icon: string|null, owner: boolean}|null} guild - Null while it is not loaded
 * @property {boolean} ticketsOnly - Whether the user can only open the ticket inbox
 */
defineProps({
  guildId: {
    type: String,
    required: true,
  },
  guild: {
    type: Object,
    default: null,
  },
  ticketsOnly: {
    type: Boolean,
    default: false,
  },
})
</script>
