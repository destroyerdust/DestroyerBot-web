<template>
  <div class="min-h-screen">
    <AppHeader @logout="logout" />

    <main class="mx-auto max-w-7xl px-4 pt-6 pb-12 sm:px-6 lg:px-8">
      <GuildHeader :guild-id="guildId" :guild="guild" />

      <div v-if="error" class="py-12" role="alert">
        <p class="flex items-start gap-3 font-medium">
          <AppIcon name="warning" class="mt-0.5 size-5 text-negative" />
          {{ error }}
        </p>
        <button type="button" class="btn btn-secondary mt-6" @click="loadPage">Try again</button>
      </div>

      <p v-else-if="!guild" role="status" class="py-12 text-sm text-soft">Loading leaderboard</p>

      <section v-else-if="!leveling.enabled" class="border-t border-line py-8">
        <h2 class="font-medium">Leveling is off</h2>
        <p class="mt-1 text-sm text-soft">Turn it on to see and change the XP of your members</p>
        <RouterLink :to="`/guild/${guildId}`" class="btn btn-secondary mt-6">
          Open settings
        </RouterLink>
      </section>

      <section v-else aria-label="Leaderboard" class="space-y-6 border-t border-line py-8">
        <form role="search" class="max-w-xl space-y-2" @submit.prevent="search">
          <label for="member-search" class="block text-sm text-soft">Find a member</label>
          <div class="flex gap-2">
            <input
              id="member-search"
              v-model="searchText"
              type="search"
              maxlength="100"
              class="field min-w-0"
              aria-describedby="member-search-help"
            />
            <button type="submit" class="btn btn-secondary">
              <AppIcon name="search" />
              Search
            </button>
          </div>
          <p id="member-search-help" class="text-xs text-faint">
            Type the start of a username or nickname. This also finds members with no XP, and shows
            up to 25
          </p>
        </form>

        <div v-if="searched" class="flex flex-wrap items-center gap-4">
          <h2 class="text-sm text-soft">Results for "{{ searched }}"</h2>
          <button type="button" class="btn btn-secondary" @click="clearSearch">
            Back to leaderboard
          </button>
        </div>

        <p role="status" class="text-sm text-soft empty:hidden">{{ statusText }}</p>

        <table v-if="members?.length" class="w-full text-sm" :aria-busy="loading">
          <thead class="text-left text-xs text-faint">
            <tr>
              <th v-if="!searched" scope="col" class="pr-3 pb-2 font-normal">
                <span aria-hidden="true">#</span><span class="sr-only">Position</span>
              </th>
              <th scope="col" class="pb-2 font-normal">Member</th>
              <th scope="col" class="pb-2 pl-3 text-right font-normal">Level</th>
              <th scope="col" class="pb-2 pl-3 text-right font-normal">XP</th>
              <th scope="col" class="pb-2 pl-3"><span class="sr-only">Edit</span></th>
            </tr>
          </thead>
          <tbody>
            <template v-for="member in members" :key="member.userId">
              <tr class="border-t border-line">
                <td v-if="!searched" class="pr-3 text-soft tabular-nums">{{ member.position }}</td>
                <td class="w-full max-w-0 py-3">
                  <div class="flex items-center gap-3">
                    <img
                      v-if="member.avatarUrl"
                      :src="member.avatarUrl"
                      alt=""
                      class="size-9 shrink-0 rounded-full bg-raised"
                    />
                    <span v-else class="size-9 shrink-0 rounded-full bg-raised"></span>
                    <div class="min-w-0">
                      <p class="truncate font-medium">{{ nameOf(member) }}</p>
                      <p class="truncate text-xs text-faint">
                        {{ member.username ?? member.userId }}
                      </p>
                    </div>
                  </div>
                </td>
                <td class="pl-3 text-right tabular-nums">{{ member.level }}</td>
                <td class="pl-3 text-right tabular-nums">{{ formatNumber(member.xp) }}</td>
                <td class="pl-3 text-right">
                  <button
                    :id="`edit-${member.userId}`"
                    type="button"
                    class="btn btn-secondary"
                    :disabled="busy"
                    :aria-expanded="editedId === member.userId"
                    :aria-label="`Edit ${nameOf(member)}`"
                    @click="editedId = editedId === member.userId ? null : member.userId"
                  >
                    Edit
                  </button>
                </td>
              </tr>
              <tr v-if="editedId === member.userId">
                <td :colspan="searched ? 4 : 5" class="pb-4">
                  <MemberXpForm
                    class="rounded-lg border border-line bg-card p-4"
                    :member-name="nameOf(member)"
                    :max-level="leveling.maxLevel"
                    :busy="busy"
                    @change="change => save(member, { action: 'change', change })"
                    @reset="reset(member)"
                    @cancel="closeForm(member)"
                  />
                </td>
              </tr>
            </template>
          </tbody>
        </table>

        <nav
          v-if="!searched && pages > 1"
          aria-label="Leaderboard pages"
          class="flex items-center gap-4"
        >
          <!-- aria-disabled keeps the focus on the button. Only one page loads at a time, because
               Discord limits how fast names can be looked up -->
          <button
            type="button"
            class="btn btn-secondary aria-disabled:opacity-50"
            :aria-disabled="loading || page <= 1"
            @click="!loading && page > 1 && showPage(page - 1)"
          >
            Previous
          </button>
          <p aria-live="polite" class="text-sm text-soft tabular-nums">
            Page {{ page }} of {{ pages }}
          </p>
          <button
            type="button"
            class="btn btn-secondary aria-disabled:opacity-50"
            :aria-disabled="loading || page >= pages"
            @click="!loading && page < pages && showPage(page + 1)"
          >
            Next
          </button>
        </nav>
      </section>
    </main>
  </div>
</template>

<script setup>
/**
 * GuildLeaderboardView component
 * Members of one server by XP, where managers can find members and change their XP and levels
 */
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '@/composables/useAuth.js'
import { useNotification } from '@/composables/useNotification.js'
import { NOTIFICATION_DURATION } from '@/utils/animations.js'
import { callApi } from '@/utils/callApi.js'
import AppHeader from '@/components/ui/AppHeader.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import GuildHeader from '@/components/ui/GuildHeader.vue'
import MemberXpForm from '@/components/ui/MemberXpForm.vue'

const guildId = useRoute().params.id
const endpoint = `/api/guilds/${guildId}/leaderboard`

const { logout } = useAuth()
const { showNotification } = useNotification()

const guild = ref(null)
const leveling = ref({})
const error = ref('')

/**
 * @typedef {Object} Member
 * @property {string} userId - Discord user ID
 * @property {string|null} name - Null when Discord did not return the member
 * @property {string|null} username
 * @property {string|null} avatarUrl
 * @property {number} xp
 * @property {number} level
 * @property {number} [position] - Not set in search results
 */

/** The members on screen, or null before the first list is loaded */
const members = ref(null)
const page = ref(1)
const pages = ref(1)
const loading = ref(false)

const searchText = ref('')
// The text whose results are on screen, or empty while the leaderboard shows
const searched = ref('')

const editedId = ref(null)
const busy = ref(false)

const nameOf = ({ name }) => name ?? 'Unknown member'
const formatNumber = number => number.toLocaleString('en-US')

const statusText = computed(() => {
  if (loading.value) return 'Loading members'
  if (members.value?.length !== 0) return ''
  return searched.value ? 'Nobody has a name that starts with this' : 'Nobody has earned any XP yet'
})

let latestLoad = 0

/**
 * Loads a page or search results. The old list stays on screen meanwhile
 * @param {{page: number}|{search: string}} query
 */
const load = async query => {
  const thisLoad = ++latestLoad
  loading.value = true
  try {
    const data = await callApi(`${endpoint}?${new URLSearchParams(query)}`)
    // Someone who clicks quickly only wants the last list
    if (thisLoad !== latestLoad) return
    members.value = data.members
    searched.value = query.search ?? ''
    if (!query.search) {
      page.value = data.page
      pages.value = data.pages
    }
    error.value = ''
  } catch (err) {
    if (thisLoad !== latestLoad) return
    // Another manager turned leveling off
    if (err.status === 409) leveling.value.enabled = false
    else if (members.value) showNotification(err.message, 'error', NOTIFICATION_DURATION.LONG)
    else error.value = err.message
  } finally {
    if (thisLoad === latestLoad) loading.value = false
  }
}

const showPage = number => {
  editedId.value = null
  return load({ page: number })
}

const clearSearch = async () => {
  searchText.value = ''
  await showPage(page.value)
  document.getElementById('member-search')?.focus()
}

const search = () => {
  const text = searchText.value.trim()
  editedId.value = null
  if (text) load({ search: text })
  else if (searched.value) clearSearch()
}

const closeForm = async ({ userId }) => {
  editedId.value = null
  await nextTick()
  document.getElementById(`edit-${userId}`)?.focus()
}

const save = async (member, body) => {
  busy.value = true
  try {
    const { xp, level, warning } = await callApi(endpoint, { ...body, userId: member.userId })
    const result = `${nameOf(member)} now has ${formatNumber(xp)} XP and is level ${level}.`
    if (warning) showNotification(`${result} ${warning}`, 'warning', NOTIFICATION_DURATION.LONG)
    else showNotification(result, 'success')
    Object.assign(member, { xp, level })
    busy.value = false
    await closeForm(member)
    // The positions may have changed. Search results have none
    if (!searched.value) load({ page: page.value })
  } catch (err) {
    if (err.status === 409) leveling.value.enabled = false
    showNotification(err.message, 'error', NOTIFICATION_DURATION.LONG)
  } finally {
    busy.value = false
  }
}

const reset = member => {
  if (confirm(`Reset ${nameOf(member)}? This deletes their XP. You can't undo this.`)) {
    save(member, { action: 'reset' })
  }
}

const loadPage = async () => {
  error.value = ''
  try {
    const data = await callApi(`/api/guilds/${guildId}`)
    guild.value = data.guild
    leveling.value = data.settings.leveling
  } catch (err) {
    error.value = err.message
    return
  }
  if (leveling.value.enabled) await load({ page: 1 })
}

onMounted(loadPage)
</script>
