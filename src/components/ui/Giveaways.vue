<template>
  <SettingCard
    title="Giveaways"
    description="Members enter with a button, and the bot picks random winners when time runs out"
  >
    <div v-if="loadError" role="alert" class="space-y-4">
      <p class="flex items-start gap-2 text-sm">
        <AppIcon name="warning" class="mt-0.5 text-negative" />
        {{ loadError }}
      </p>
      <button type="button" class="btn btn-secondary" @click="load">Try again</button>
    </div>

    <p v-else-if="!giveaways" role="status" class="text-sm text-soft">Loading giveaways</p>

    <template v-else-if="!form">
      <p v-if="giveaways.length === 0" class="text-sm text-soft">No giveaways yet</p>
      <ul v-else class="space-y-2">
        <li
          v-for="giveaway in giveaways"
          :key="giveaway.id"
          tabindex="-1"
          class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-raised py-2 pr-2 pl-3"
        >
          <div class="min-w-0 flex-1 basis-60">
            <p class="text-sm wrap-anywhere">{{ giveaway.prize }}</p>
            <p class="text-xs text-soft">
              {{ count(giveaway.entryCount, 'entry', 'entries') }},
              {{ count(giveaway.winnerCount, 'winner', 'winners')
              }}<template v-if="giveaway.messageId"
                >,
                <a
                  :href="postUrl(giveaway)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="underline hover:text-ink"
                  :aria-label="`Open the post of ${giveaway.prize} in Discord`"
                  >posted in {{ channelName(giveaway.channelId) }}</a
                ></template
              >
            </p>
            <div role="status" class="text-xs text-soft">
              <p class="wrap-anywhere">{{ statusText(giveaway) }}</p>
              <p v-if="giveaway.problem" class="mt-1 flex items-start gap-2 text-sm text-accent">
                <AppIcon name="warning" class="mt-0.5" />
                {{ problemText(giveaway) }}
              </p>
            </div>
          </div>
          <!-- aria-disabled keeps the focus on the button while the bot works -->
          <div v-if="giveaway.status === 'active'" class="flex gap-2">
            <button
              type="button"
              class="btn btn-secondary aria-disabled:opacity-50"
              :aria-disabled="isLocked(giveaway)"
              :aria-label="`End ${giveaway.prize}`"
              @click="change(giveaway, 'end')"
            >
              End
            </button>
            <button
              type="button"
              class="btn btn-secondary aria-disabled:opacity-50"
              :aria-disabled="isLocked(giveaway)"
              :aria-label="`Cancel ${giveaway.prize}`"
              @click="cancel(giveaway)"
            >
              Cancel
            </button>
          </div>
          <form
            v-else-if="giveaway.status === 'ended'"
            class="flex min-w-0 gap-2"
            @submit.prevent="
              change(giveaway, 'reroll', $event.target.elements.winner?.value || null)
            "
          >
            <select
              v-if="giveaway.winners.length > 1"
              name="winner"
              class="field min-w-0"
              :aria-label="`Who to replace in ${giveaway.prize}`"
            >
              <option value="">All winners</option>
              <option v-for="winner in giveaway.winners" :key="winner.id" :value="winner.id">
                {{ nameOf(winner) }}
              </option>
            </select>
            <button
              type="submit"
              class="btn btn-secondary aria-disabled:opacity-50"
              :aria-disabled="isLocked(giveaway)"
              :aria-label="`Reroll ${giveaway.prize}`"
            >
              Reroll
            </button>
          </form>
        </li>
      </ul>
      <button
        ref="newButton"
        type="button"
        class="btn btn-secondary"
        :disabled="isFull"
        @click="openForm"
      >
        {{ isFull ? 'End a giveaway to start another' : 'New giveaway' }}
      </button>
    </template>

    <form v-else class="space-y-4" aria-label="New giveaway" :inert="busy" @submit.prevent="start">
      <div class="space-y-2">
        <label for="giveaway-prize" class="block text-sm text-soft">Prize</label>
        <input
          id="giveaway-prize"
          ref="prizeInput"
          v-model="form.prize"
          type="text"
          maxlength="100"
          required
          class="field"
        />
      </div>
      <div class="space-y-2">
        <label for="giveaway-description" class="block text-sm text-soft">Description</label>
        <textarea
          id="giveaway-description"
          v-model="form.description"
          maxlength="2000"
          rows="3"
          class="field"
        ></textarea>
      </div>
      <fieldset class="min-w-0 space-y-2" aria-describedby="giveaway-duration-help">
        <legend class="text-sm text-soft">Duration</legend>
        <div class="grid grid-cols-3 gap-4">
          <div v-for="{ unit, label, max } in DURATION_FIELDS" :key="unit" class="space-y-2">
            <label :for="`giveaway-${unit}`" class="block text-sm text-soft">{{ label }}</label>
            <input
              :id="`giveaway-${unit}`"
              v-model.number="form[unit]"
              type="number"
              min="0"
              :max="max"
              step="1"
              required
              class="field"
            />
          </div>
        </div>
        <p id="giveaway-duration-help" class="text-xs text-faint">
          From 1 minute to 60 days, counted from when you start it
        </p>
      </fieldset>
      <div class="space-y-2">
        <label for="giveaway-winners" class="block text-sm text-soft">Winners</label>
        <input
          id="giveaway-winners"
          v-model.number="form.winnerCount"
          type="number"
          min="1"
          max="20"
          step="1"
          required
          class="field sm:w-40"
        />
      </div>
      <ChannelSelector
        v-model="form.channelId"
        :channels="channels"
        label="Channel for the giveaway"
        :warning="channelWarning"
      />
      <div class="space-y-2">
        <label for="giveaway-role" class="block text-sm text-soft">Required role</label>
        <p v-if="roleWarning" class="flex items-start gap-2 text-sm text-accent">
          <AppIcon name="warning" class="mt-0.5" />
          {{ roleWarning }}
        </p>
        <select id="giveaway-role" v-model="form.requiredRoleId" class="field">
          <option :value="null">None, everyone can enter</option>
          <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
        </select>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="space-y-2">
          <label for="giveaway-account-days" class="block text-sm text-soft"
            >Minimum account age in days</label
          >
          <input
            id="giveaway-account-days"
            v-model.number="form.minAccountDays"
            type="number"
            min="0"
            max="3650"
            step="1"
            required
            class="field"
            aria-describedby="giveaway-days-help"
          />
        </div>
        <div class="space-y-2">
          <label for="giveaway-server-days" class="block text-sm text-soft"
            >Minimum days in this server</label
          >
          <input
            id="giveaway-server-days"
            v-model.number="form.minServerDays"
            type="number"
            min="0"
            max="3650"
            step="1"
            required
            class="field"
            aria-describedby="giveaway-days-help"
          />
        </div>
      </div>
      <p id="giveaway-days-help" class="text-xs text-faint">0 means no minimum</p>

      <div class="flex items-center gap-2">
        <button type="submit" class="btn btn-primary" :disabled="busy">Start giveaway</button>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="closeForm">
          Cancel
        </button>
      </div>
    </form>
  </SettingCard>
</template>

<script setup>
/**
 * Giveaways component
 * Lists the giveaways of a server, and asks the bot to start, end, cancel or reroll one. Works on
 * its own, so it goes outside the settings form
 *
 * @example
 * <Giveaways :guild-id="guildId" :roles="roles" :channels="channels" />
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useNotification } from '@/composables/useNotification.js'
import { NOTIFICATION_DURATION } from '@/utils/animations.js'
import { callApi } from '@/utils/callApi.js'
import AppIcon from '@/components/ui/AppIcon.vue'
import ChannelSelector from '@/components/ui/ChannelSelector.vue'
import SettingCard from '@/components/ui/SettingCard.vue'

/** Most giveaways that can start or run at the same time in a server */
const MAX_OPEN = 10

/** How long to wait before asking again whether the bot is done. It looks for work every 5 seconds */
const POLL_DELAY = 3000

const DURATION_FIELDS = [
  { unit: 'days', label: 'Days', max: 60 },
  { unit: 'hours', label: 'Hours', max: 23 },
  { unit: 'minutes', label: 'Minutes', max: 59 },
]

const NEW_GIVEAWAY = {
  prize: '',
  description: '',
  days: 1,
  hours: 0,
  minutes: 0,
  winnerCount: 1,
  channelId: null,
  requiredRoleId: null,
  minAccountDays: 0,
  minServerDays: 0,
}

const PENDING_TEXT = {
  start: 'Starting',
  end: 'Ending',
  cancel: 'Cancelling',
  reroll: 'Rerolling',
}

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} guildId - Server ID
 * @property {Role[]} roles - All roles of the server, as in RoleSelector. Empty while they are not loaded
 * @property {Channel[]} channels - Text channels, as in ChannelSelector
 * @property {string} [roleWarning] - Why roles can't be picked
 * @property {string} [channelWarning] - Why channels can't be picked
 */
const props = defineProps({
  guildId: {
    type: String,
    required: true,
  },
  roles: {
    type: Array,
    required: true,
  },
  channels: {
    type: Array,
    required: true,
  },
  roleWarning: {
    type: String,
    default: '',
  },
  channelWarning: {
    type: String,
    default: '',
  },
})

const { showNotification } = useNotification()

// The list from api/_guilds/giveaways.js, or null before it is loaded
const giveaways = ref(null)
const loadError = ref('')
const busy = ref(false)

// The new giveaway, or null while the list shows
const form = ref(null)

const prizeInput = ref(null)
const newButton = ref(null)

const isDirty = computed(
  () => form.value !== null && JSON.stringify(form.value) !== JSON.stringify(NEW_GIVEAWAY)
)
// The page warns before it closes with unsaved changes
defineExpose({ isDirty })

const isFull = computed(
  () =>
    giveaways.value.filter(({ status }) => ['starting', 'active'].includes(status)).length >=
    MAX_OPEN
)
const isLocked = giveaway => busy.value || giveaway.pendingAction !== null

const count = (number, one, many) =>
  `${number.toLocaleString('en-US')} ${number === 1 ? one : many}`
const nameOf = ({ name }) => name ?? 'Unknown member'
const formatTime = time =>
  new Date(time).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })

const statusText = ({ status, pendingAction, endsAt, endedAt, winners }) => {
  if (pendingAction) return PENDING_TEXT[pendingAction]
  if (status === 'starting') return 'Starting'
  if (status === 'active') return `Ends ${formatTime(endsAt)}`
  if (status === 'cancelled') return 'Cancelled'
  if (status === 'failed') return 'Not started'
  const ended = `Ended ${formatTime(endedAt)}`
  if (winners.length === 0) return `${ended}. No valid entries, so there is no winner.`
  return `${ended}. Won by ${new Intl.ListFormat('en').format(winners.map(nameOf))}`
}

const channelName = id => {
  const channel = props.channels.find(({ id: other }) => other === id)
  return channel ? `#${channel.name}` : 'a channel'
}
// The bot writes channels the way Discord does, such as <#123>
const problemText = ({ problem }) => problem.replace(/<#(\d+)>/g, (_, id) => channelName(id))
const postUrl = ({ channelId, messageId }) =>
  `https://discord.com/channels/${props.guildId}/${channelId}/${messageId}`

const callGiveaways = body => callApi(`/api/guilds/${props.guildId}/giveaways`, body)

let timer = null
// Goes up with every load. An answer to an earlier one is out of date, so it is dropped
let latestLoad = 0

const stopLoading = () => {
  clearTimeout(timer)
  latestLoad++
}

/** Loads the list, and keeps asking while the bot has something to do and the page is in view */
const load = async () => {
  stopLoading()
  const thisLoad = latestLoad
  loadError.value = ''
  try {
    const loaded = await callGiveaways()
    if (thisLoad !== latestLoad) return
    const row = document.activeElement.closest('li')
    giveaways.value = loaded.giveaways
    // The focused button may be gone, because a giveaway that ended has other ones
    await nextTick()
    if (document.activeElement === document.body) row?.focus()
  } catch (err) {
    if (thisLoad !== latestLoad) return
    // A list that is already on screen stays there
    if (!giveaways.value) loadError.value = err.message
  }
  const isWaiting = giveaways.value?.some(({ pendingAction }) => pendingAction)
  if (isWaiting && !document.hidden && thisLoad === latestLoad) timer = setTimeout(load, POLL_DELAY)
}

const loadWhenVisible = () => {
  if (document.hidden) stopLoading()
  else load()
}

/** Runs one action at a time, so a double click can't start two giveaways */
const run = async action => {
  const focused = document.activeElement
  busy.value = true
  try {
    await action()
  } catch (err) {
    showNotification(err.message, 'error', NOTIFICATION_DURATION.LONG)
  } finally {
    busy.value = false
    // Blocking the form drops the focus
    await nextTick()
    if (document.activeElement === document.body) focused.focus()
  }
}

const openForm = async () => {
  form.value = { ...NEW_GIVEAWAY }
  await nextTick()
  prizeInput.value.focus()
}

const showList = async () => {
  form.value = null
  await nextTick()
  newButton.value.focus()
}

const closeForm = () => {
  if (!isDirty.value || confirm('Discard this giveaway?')) showList()
}

const start = () =>
  run(async () => {
    const { days, hours, minutes, ...giveaway } = form.value
    const durationMinutes = (days * 24 + hours) * 60 + minutes
    await callGiveaways({ action: 'start', giveaway: { ...giveaway, durationMinutes } })
    showNotification('The bot is starting your giveaway', 'success')
    await load()
    await showList()
  })

const change = (giveaway, action, userId) => {
  if (isLocked(giveaway)) return
  run(async () => {
    try {
      await callGiveaways({ action, id: giveaway.id, userId })
    } finally {
      // Also after a refusal, because the list is then out of date
      await load()
    }
  })
}

const cancel = giveaway => {
  if (isLocked(giveaway)) return
  if (confirm(`Cancel "${giveaway.prize}"? It ends with no winners, and you can't undo this.`)) {
    change(giveaway, 'cancel')
  }
}

onMounted(() => {
  document.addEventListener('visibilitychange', loadWhenVisible)
  load()
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', loadWhenVisible)
  stopLoading()
})
</script>
