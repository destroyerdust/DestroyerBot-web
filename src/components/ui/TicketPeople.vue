<template>
  <section ref="section" aria-labelledby="ticket-people-heading" class="space-y-4">
    <h3 id="ticket-people-heading" ref="heading" tabindex="-1" class="text-sm font-medium">
      People in this ticket
    </h3>
    <p v-if="error" role="alert" class="flex items-start gap-2 text-sm text-accent">
      <AppIcon name="warning" class="mt-0.5" />
      {{ error }}
    </p>
    <p v-else-if="!people" role="status" class="text-sm text-soft">Loading people</p>
    <ul v-if="people" class="space-y-2">
      <li v-for="person in people" :key="person.id" class="flex items-center gap-3">
        <img :src="person.avatarUrl" alt="" class="size-8 shrink-0 rounded-full bg-raised" />
        <p class="min-w-0 flex-1 truncate text-sm">
          {{ person.name }}
          <span class="text-xs text-faint">{{
            person.id === ticket.openerId ? 'Opened this ticket' : person.username
          }}</span>
        </p>
        <!-- aria-disabled keeps the focus on the button while the bot works -->
        <button
          v-if="isOpen && person.id !== ticket.openerId"
          type="button"
          class="btn btn-secondary aria-disabled:opacity-50"
          :aria-disabled="locked"
          :aria-label="`Remove ${person.name}`"
          @click="locked || $emit('remove', person.id)"
        >
          Remove
        </button>
      </li>
    </ul>

    <form v-if="isOpen" role="search" class="space-y-2" @submit.prevent="search">
      <label for="ticket-person" class="block text-sm text-soft">Find a member to add</label>
      <div class="flex gap-2">
        <input
          id="ticket-person"
          ref="searchInput"
          v-model="searchText"
          type="search"
          maxlength="100"
          class="field min-w-0"
        />
        <button type="submit" class="btn btn-secondary">
          <AppIcon name="search" />
          Search
        </button>
      </div>
      <p role="status" class="text-sm text-soft empty:hidden">{{ searchStatus }}</p>
      <ul v-if="found?.length" class="space-y-2" aria-label="Members found">
        <li v-for="person in found" :key="person.id" class="flex items-center gap-3">
          <img :src="person.avatarUrl" alt="" class="size-8 shrink-0 rounded-full bg-raised" />
          <p class="min-w-0 flex-1 truncate text-sm">
            {{ person.name }} <span class="text-xs text-faint">{{ person.username }}</span>
          </p>
          <button
            type="button"
            class="btn btn-secondary aria-disabled:opacity-50"
            :aria-disabled="locked"
            :aria-label="`Add ${person.name}`"
            @click="locked || add(person.id)"
          >
            Add
          </button>
        </li>
      </ul>
    </form>
  </section>
</template>

<script setup>
/**
 * TicketPeople component
 * Who can read a ticket, with buttons to remove people and a search to add them. The page sends the
 * changes
 *
 * @example
 * <TicketPeople :endpoint="endpoint" :ticket="ticket" :locked="isLocked" :last-message-id="id" @add="add" @remove="remove" />
 */
import { computed, ref, watch } from 'vue'
import { callApi } from '@/utils/callApi.js'
import { keepFocus } from '@/utils/keepFocus.js'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} endpoint - Address of the tickets API of this server
 * @property {Object} ticket - From api/_guilds/tickets.js
 * @property {boolean} locked - Whether another change is still running
 * @property {string} lastMessageId - Discord and the bot write a message when people change, so a new
 *   one loads the list again
 */
const props = defineProps({
  endpoint: {
    type: String,
    required: true,
  },
  ticket: {
    type: Object,
    required: true,
  },
  locked: {
    type: Boolean,
    required: true,
  },
  lastMessageId: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['add', 'remove'])

const section = ref(null)
const heading = ref(null)
const searchInput = ref(null)

/** Null while they are not loaded */
const people = ref(null)
const error = ref('')
const searchText = ref('')
/** The search results, or null before a search */
const found = ref(null)
const searchStatus = ref('')

const isOpen = computed(() => props.ticket.status === 'open')

const ask = query =>
  callApi(`${props.endpoint}?${new URLSearchParams({ id: props.ticket.id, ...query })}`)

let latestLoad = 0
const load = async () => {
  const thisLoad = ++latestLoad
  try {
    const loaded = await ask({ people: '1' })
    if (thisLoad !== latestLoad) return
    await keepFocus(
      () => section.value,
      () => heading.value,
      () => {
        people.value = loaded.people
        error.value = ''
      }
    )
  } catch (err) {
    if (thisLoad === latestLoad) error.value = err.message
  }
}
watch(() => props.lastMessageId, load, { immediate: true })

let latestSearch = 0
const search = async () => {
  const thisSearch = ++latestSearch
  const text = searchText.value.trim()
  found.value = null
  searchStatus.value = text ? 'Searching' : ''
  if (!text) return
  try {
    const { people: results } = await ask({ search: text })
    if (thisSearch !== latestSearch) return
    found.value = results
    searchStatus.value = results.length > 0 ? '' : 'Nobody has a name that starts with this'
  } catch (err) {
    if (thisSearch === latestSearch) searchStatus.value = err.message
  }
}

const add = id => {
  emit('add', id)
  // The button goes away with the results
  searchInput.value.focus()
  searchText.value = ''
  found.value = null
}
</script>
