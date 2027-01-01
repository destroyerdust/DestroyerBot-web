<template>
  <div class="min-h-screen">
    <AppHeader @logout="logout" />

    <!-- Loading State -->
    <p v-if="loading" role="status" class="px-4 py-12 text-center text-sm text-soft">
      Loading dashboard
    </p>

    <!-- Not Authenticated -->
    <main v-else-if="!user" class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 class="text-3xl font-medium">Log in to see your servers</h1>
      <p class="mt-2 text-soft">DestroyerBot uses your Discord account to find them</p>
      <a :href="discordAuthUrl" class="btn btn-lg btn-discord mt-6">
        <AppIcon name="discord" class="size-5" />
        Log in with Discord
      </a>
    </main>

    <!-- Dashboard Content -->
    <main
      v-else
      class="mx-auto grid max-w-7xl gap-12 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_20rem] lg:px-8 lg:py-12"
    >
      <section aria-labelledby="servers-heading">
        <h1 id="servers-heading" class="text-3xl font-medium">
          Servers
          <span v-if="!loadingGuilds && !guildsFailed" class="ml-1 text-faint tabular-nums">{{
            guilds.length
          }}</span>
        </h1>
        <p class="mt-2 text-sm text-soft">Servers you can manage or answer tickets in</p>

        <!-- Loading Guilds - Skeleton -->
        <div
          v-if="loadingGuilds"
          role="status"
          aria-label="Loading your servers"
          class="mt-6 divide-y divide-line rounded-xl border border-line bg-card"
        >
          <div v-for="i in 4" :key="i" class="flex h-18 animate-pulse items-center gap-4 px-4">
            <div class="size-10 rounded-full bg-raised"></div>
            <div class="h-4 w-40 rounded bg-raised"></div>
          </div>
        </div>

        <!-- Failed -->
        <div
          v-else-if="guildsFailed"
          role="alert"
          class="mt-6 rounded-xl border border-line bg-card p-6"
        >
          <h2 class="font-medium">Your servers couldn't be loaded</h2>
          <p class="mt-1 text-sm text-soft">Reload the page to try again.</p>
        </div>

        <!-- No Servers -->
        <div v-else-if="guilds.length === 0" class="mt-6 rounded-xl border border-line bg-card p-6">
          <h2 class="font-medium">No servers to manage yet</h2>
          <p class="mt-1 max-w-lg text-sm text-soft">
            You need the Manage Server permission in a Discord server, or a role that answers its
            tickets, for it to show up here. Inviting DestroyerBot to a new server is coming soon.
          </p>
        </div>

        <!-- Servers -->
        <ul
          v-else
          class="mt-6 divide-y divide-line overflow-hidden rounded-xl border border-line bg-card"
        >
          <li v-for="guild in guilds" :key="guild.id">
            <RouterLink
              :to="`/guild/${guild.id}${guild.access === 'tickets' ? '/tickets' : ''}`"
              class="flex h-18 items-center gap-4 px-4 transition-colors hover:bg-raised focus-visible:-outline-offset-2"
            >
              <GuildIcon :guild="guild" class="size-10 text-sm" />
              <span class="min-w-0 flex-1 truncate font-medium">{{ guild.name }}</span>
              <span class="text-sm text-soft">{{
                guild.owner ? 'Owner' : guild.access === 'tickets' ? 'Ticket staff' : 'Manager'
              }}</span>
              <AppIcon name="chevron-right" class="text-faint" />
            </RouterLink>
          </li>
        </ul>
      </section>

      <!-- Account -->
      <aside aria-labelledby="account-heading">
        <h2 id="account-heading" class="text-sm text-soft">Signed in as</h2>
        <div class="mt-4 flex items-center gap-3">
          <img :src="userAvatar" alt="" class="size-10 rounded-full" />
          <div class="min-w-0">
            <p class="truncate font-medium">{{ user.username }}</p>
            <p class="truncate text-sm text-soft">{{ user.email || 'No email provided' }}</p>
          </div>
        </div>
        <p class="mt-4 text-xs text-faint">
          User ID <span class="ml-1 font-mono">{{ user.id }}</span>
        </p>
      </aside>
    </main>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useAuth } from '@/composables/useAuth.js'
import { callApi } from '@/utils/callApi.js'
import AppHeader from '@/components/ui/AppHeader.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import GuildIcon from '@/components/ui/GuildIcon.vue'

// Use auth composable for authentication logic
const { user, loading, discordAuthUrl, userAvatar, loadUserFromCookie, logout } = useAuth()

const guilds = ref([])
const loadingGuilds = ref(false)
const guildsFailed = ref(false)

const fetchGuilds = async () => {
  loadingGuilds.value = true
  try {
    guilds.value = (await callApi('/api/guilds')).guilds
  } catch (error) {
    // Discord no longer accepts the login, so offer a new one
    if (error.status === 401) user.value = null
    else guildsFailed.value = true
  } finally {
    loadingGuilds.value = false
  }
}

onMounted(async () => {
  // Load user from cookie using composable
  loadUserFromCookie()

  if (user.value) {
    await fetchGuilds()
  }
})
</script>
