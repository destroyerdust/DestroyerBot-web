<template>
  <div class="min-h-screen">
    <AppHeader @logout="logout" />

    <main class="mx-auto max-w-7xl px-4 pt-6 pb-12 sm:px-6 lg:px-8">
      <GuildHeader :guild-id="guildId" :guild="list?.guild" :tickets-only="!list?.canManage" />

      <div v-if="error" class="py-12" role="alert">
        <p class="flex items-start gap-3 font-medium">
          <AppIcon name="warning" class="mt-0.5 size-5 text-negative" />
          {{ error }}
        </p>
        <button type="button" class="btn btn-secondary mt-6" @click="reload">Try again</button>
      </div>

      <p v-else-if="!list" role="status" class="py-12 text-sm text-soft">Loading tickets</p>

      <div v-else class="gap-8 border-t border-line py-8 lg:grid lg:grid-cols-[22rem_1fr]">
        <!-- On a small screen an open ticket takes the place of the list -->
        <section
          ref="section"
          aria-labelledby="tickets-heading"
          class="min-w-0 space-y-4"
          :class="ticketId && 'hidden lg:block'"
        >
          <h2 id="tickets-heading" ref="heading" tabindex="-1" class="font-medium">Tickets</h2>
          <form aria-label="Filter tickets" class="space-y-4" @submit.prevent>
            <div class="grid grid-cols-2 gap-4">
              <div class="min-w-0 space-y-2">
                <label for="ticket-status" class="block text-sm text-soft">Status</label>
                <select
                  id="ticket-status"
                  class="field"
                  :value="filters.status ?? 'open'"
                  @change="filter({ status: $event.target.value })"
                >
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div class="min-w-0 space-y-2">
                <label for="ticket-type" class="block text-sm text-soft">Type</label>
                <select
                  id="ticket-type"
                  class="field"
                  :value="filters.type ?? ''"
                  @change="filter({ type: $event.target.value || undefined })"
                >
                  <option value="">All types</option>
                  <option v-for="type in list.types" :key="type.id" :value="type.id">
                    {{ type.name }}
                  </option>
                </select>
              </div>
            </div>
            <label class="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                class="size-4 accent-ink"
                :checked="filters.claimed === 'me'"
                @change="filter({ claimed: $event.target.checked ? 'me' : undefined })"
              />
              Claimed by me
            </label>
          </form>

          <p role="status" class="text-sm text-soft empty:hidden">{{ statusText }}</p>

          <ul
            v-if="list.tickets.length"
            class="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card"
          >
            <li v-for="ticket in list.tickets" :key="ticket.id">
              <RouterLink
                :id="`ticket-${ticket.id}`"
                :to="{ query: { ...filters, ticket: ticket.id } }"
                :aria-current="ticket.id === ticketId || undefined"
                class="block space-y-1 px-4 py-3 text-sm transition-colors hover:bg-raised focus-visible:-outline-offset-2 aria-current:bg-raised"
              >
                <span class="block truncate font-medium">{{ ticket.subject }}</span>
                <span class="block truncate text-xs text-soft">
                  {{ formatNumber(ticket.number) }}, {{ ticket.typeName }}, {{ ticket.openerName }}
                </span>
                <span class="block text-xs wrap-anywhere text-soft">
                  <template v-if="ticket.status === 'closed'"
                    >Closed on {{ formatTime(ticket.closedAt) }}</template
                  >
                  <template v-else>
                    <span :class="ticket.waitingOn === 'staff' && 'text-accent'"
                      >Waiting on {{ ticket.waitingOn }}</span
                    >, last message {{ formatTime(ticket.lastActivityAt) }}
                  </template>
                </span>
                <span v-if="ticket.claimedBy" class="block truncate text-xs text-soft">
                  Claimed by
                  {{ ticket.claimedBy.id === list.me.id ? 'you' : ticket.claimedBy.name }}
                </span>
              </RouterLink>
            </li>
          </ul>

          <nav v-if="list.pages > 1" aria-label="Ticket pages" class="flex items-center gap-4">
            <!-- aria-disabled keeps the focus on the button -->
            <button
              type="button"
              class="btn btn-secondary aria-disabled:opacity-50"
              :aria-disabled="list.page <= 1"
              @click="list.page > 1 && filter({ page: list.page - 1 })"
            >
              Previous
            </button>
            <p aria-live="polite" class="text-sm text-soft tabular-nums">
              Page {{ list.page }} of {{ list.pages }}
            </p>
            <button
              type="button"
              class="btn btn-secondary aria-disabled:opacity-50"
              :aria-disabled="list.page >= list.pages"
              @click="list.page < list.pages && filter({ page: list.page + 1 })"
            >
              Next
            </button>
          </nav>
        </section>

        <div v-if="ticketId" class="min-w-0 space-y-4">
          <RouterLink
            :to="{ query: filters }"
            class="inline-flex items-center gap-2 text-sm text-soft transition-colors hover:text-ink lg:hidden"
          >
            <AppIcon name="arrow-left" />
            All tickets
          </RouterLink>
          <TicketConversation
            :key="ticketId"
            :guild-id="guildId"
            :ticket-id="ticketId"
            :me="list.me"
            @changed="reload"
          />
        </div>
        <p v-else-if="list.tickets.length" class="hidden text-sm text-soft lg:block">
          Pick a ticket to read it
        </p>
      </div>
    </main>
  </div>
</template>

<script setup>
/**
 * GuildTicketsView component
 * Ticket inbox of one server, for people who answer its tickets. The filters and the open ticket are
 * in the address, so the back button works and a ticket can be linked to
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth.js'
import { usePolling } from '@/composables/usePolling.js'
import { TICKET_DELAY } from '@/utils/animations.js'
import { callApi } from '@/utils/callApi.js'
import { formatTime } from '@/utils/formatTime.js'
import { keepFocus } from '@/utils/keepFocus.js'
import { ticketDrafts } from '@/utils/ticketDrafts.js'
import { formatNumber } from '@/utils/ticketMessages.js'
import AppHeader from '@/components/ui/AppHeader.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import GuildHeader from '@/components/ui/GuildHeader.vue'
import TicketConversation from '@/components/ui/TicketConversation.vue'

const route = useRoute()
const router = useRouter()
const guildId = route.params.id
const { logout } = useAuth()

const section = ref(null)
const heading = ref(null)

/** The response of api/_guilds/tickets.js, or null while it is not loaded */
const list = ref(null)
const error = ref('')
const loading = ref(false)
const delayed = ref(false)

const ticketId = computed(() => route.query.ticket)
const filters = computed(() => {
  const { ticket, ...others } = route.query
  return others
})

const statusText = computed(() => {
  if (loading.value) return 'Loading tickets'
  if (delayed.value) return 'Updates are delayed'
  if (list.value.tickets.length > 0) return ''
  if (list.value.types.length === 0) return 'No ticket types yet. Add one in the settings'
  const { status, type, claimed } = filters.value
  if (type || claimed) return 'No tickets match these filters'
  return status === 'closed' ? 'No closed tickets' : 'No open tickets'
})

const { reload } = usePolling(async isCurrent => {
  try {
    const loaded = await callApi(
      `/api/guilds/${guildId}/tickets?${new URLSearchParams(filters.value)}`
    )
    if (!isCurrent()) return null
    await keepFocus(
      () => section.value,
      () => heading.value,
      () => {
        list.value = loaded
        error.value = ''
        loading.value = false
        delayed.value = false
      }
    )
    return TICKET_DELAY.LIST
  } catch (err) {
    if (!isCurrent()) return null
    loading.value = false
    const isLost = [401, 403, 404].includes(err.status)
    if (list.value && !isLost) delayed.value = true
    else {
      // The user may no longer see the tickets, so they can't stay on screen
      list.value = null
      error.value =
        err.status === 403 ? 'You need a role that answers tickets to open this page.' : err.message
    }
    return isLost ? null : TICKET_DELAY.SLOW
  }
})

const filter = changes => router.replace({ query: { ...route.query, page: undefined, ...changes } })

watch(
  () => new URLSearchParams(filters.value).toString(),
  () => {
    loading.value = true
    reload()
  }
)

// Opening a ticket moves the focus to it, and going back moves it to where it was in the list
watch(ticketId, async (id, previousId) => {
  await nextTick()
  const target = document.getElementById(id ? 'ticket-heading' : `ticket-${previousId}`)
  ;(target ?? heading.value)?.focus()
})

const warnBeforeUnload = event => {
  if (Object.values(ticketDrafts).some(draft => draft.trim())) event.preventDefault()
}
onMounted(() => window.addEventListener('beforeunload', warnBeforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
</script>
