<template>
  <fieldset class="min-w-0 space-y-2">
    <legend class="text-sm text-soft">Streamers</legend>

    <div v-if="loadError" role="alert" class="space-y-2">
      <p class="flex items-start gap-2 text-sm text-accent">
        <AppIcon name="warning" class="mt-0.5" />
        {{ loadError }}
      </p>
      <button type="button" class="btn btn-secondary" @click="load">Try again</button>
    </div>

    <ul v-if="modelValue.length" class="space-y-2">
      <li
        v-for="(streamer, index) in modelValue"
        :key="keyOf(streamer)"
        class="space-y-4 rounded-lg border border-line bg-raised py-2 pr-2 pl-3"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div class="min-w-0 flex-1 basis-60">
            <p class="text-sm wrap-anywhere">
              <a
                v-if="stateOf(streamer)?.url"
                :href="stateOf(streamer).url"
                target="_blank"
                rel="noopener noreferrer"
                class="underline hover:text-ink"
                >{{ displayName(streamer) }}</a
              >
              <template v-else>{{ displayName(streamer) }}</template>
              <span class="text-soft"> on {{ PLATFORM_LABELS[streamer.platform] }}</span>
            </p>
            <p role="status" class="text-xs wrap-anywhere text-soft">{{ statusText(streamer) }}</p>
            <p
              v-for="problem in problems(streamer)"
              :key="problem"
              class="mt-1 flex items-start gap-2 text-sm text-accent"
            >
              <AppIcon name="warning" class="mt-0.5" />
              {{ problem }}
            </p>
          </div>
          <div class="flex gap-2">
            <button
              type="button"
              class="btn btn-secondary"
              :aria-expanded="editing === keyOf(streamer)"
              :aria-label="`Edit ${nameOnPlatform(streamer)}`"
              @click="editing = editing === keyOf(streamer) ? null : keyOf(streamer)"
            >
              {{ editing === keyOf(streamer) ? 'Close' : 'Edit' }}
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              :aria-label="`Remove ${nameOnPlatform(streamer)}`"
              @click="remove(index)"
            >
              Remove
            </button>
          </div>
        </div>

        <div v-if="editing === keyOf(streamer)" class="space-y-4 pb-2">
          <div class="grid gap-4 sm:grid-cols-2">
            <div v-for="{ field, label, noun, list } in PICKERS" :key="field" class="space-y-2">
              <label :for="`${id}-${field}`" class="block text-sm text-soft">{{ label }}</label>
              <select
                :id="`${id}-${field}`"
                :value="streamer[field] ?? ''"
                class="field"
                @change="update(index, { [field]: $event.target.value || null })"
              >
                <option value="">Use the {{ noun.toLowerCase() }} above</option>
                <option
                  v-if="streamer[field] && !findIn(list, streamer[field])"
                  :value="streamer[field]"
                >
                  {{ noun }} {{ streamer[field] }}
                </option>
                <option v-for="option in props[list]" :key="option.id" :value="option.id">
                  {{ option.name }}
                </option>
              </select>
            </div>
          </div>
          <div class="space-y-2">
            <label :for="`${id}-message`" class="block text-sm text-soft">Message</label>
            <textarea
              :id="`${id}-message`"
              :value="streamer.message ?? ''"
              maxlength="1000"
              rows="3"
              class="field"
              :aria-describedby="`${id}-message-help`"
              @input="
                update(index, {
                  message: ($event.target.value.trim() && $event.target.value) || null,
                })
              "
            ></textarea>
            <p :id="`${id}-message-help`" class="text-xs text-faint">
              Leave it empty to use the message above
            </p>
          </div>
        </div>
      </li>
    </ul>

    <div class="flex flex-wrap gap-2">
      <select v-model="platform" class="field w-32" aria-label="Platform" :disabled="isFull">
        <option v-for="(label, value) in PLATFORM_LABELS" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
      <!-- Enter would save the whole page. It also ends the input of Japanese and Chinese names -->
      <input
        ref="nameInput"
        v-model="typed"
        type="text"
        maxlength="200"
        autocomplete="off"
        placeholder="Name or link"
        class="field min-w-0 flex-1 basis-48"
        aria-label="Name or link of the streamer"
        :aria-describedby="`${id}-add-help`"
        :aria-invalid="Boolean(addError)"
        :disabled="isFull"
        @keydown.enter.prevent="$event.isComposing || add()"
      />
      <button type="button" class="btn btn-secondary" :disabled="isFull" @click="add">
        {{ isFull ? 'Remove a streamer to add another' : 'Add' }}
      </button>
    </div>
    <p v-if="addError" role="alert" class="flex items-start gap-2 text-sm wrap-anywhere">
      <AppIcon name="warning" class="mt-0.5 text-negative" />
      {{ addError }}
    </p>
    <p :id="`${id}-add-help`" class="text-xs text-faint">
      Up to 25 streamers. The bot looks up new ones within about 5 minutes after you save
    </p>
  </fieldset>
</template>

<script setup>
/**
 * LiveStreamers component
 * Lists the followed streamers with what the bot knows about them, and adds, edits and removes them.
 * The changes are saved with the settings form. Call `load` after that, so the page follows the
 * bot while it looks up new streamers
 *
 * @example
 * <LiveStreamers
 *   ref="liveStreamers"
 *   v-model="settings.live.streamers"
 *   :guild-id="guildId"
 *   :roles="roles"
 *   :channels="channels"
 * />
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { POLL_DELAY, POLL_LIMIT, POLL_OFFLINE_DELAY } from '@/utils/animations.js'
import { callApi } from '@/utils/callApi.js'
import { PLATFORM_LABELS, parseStreamer } from '@/utils/streamerNames.js'
import AppIcon from '@/components/ui/AppIcon.vue'

const MAX_STREAMERS = 25

const PICKERS = [
  { field: 'channelId', label: 'Channel', noun: 'Channel', list: 'channels' },
  { field: 'roleId', label: 'Role to ping', noun: 'Role', list: 'roles' },
]

/**
 * Component props
 * @typedef {Object} Streamer
 * @property {string} platform - A key of PLATFORM_LABELS
 * @property {string} name - In the form that parseStreamer returns
 * @property {string|null} channelId - Null uses the channel of the server. The next two work the same
 * @property {string|null} message
 * @property {string|null} roleId
 *
 * @typedef {Object} Props
 * @property {Streamer[]} modelValue - Followed streamers
 * @property {string} guildId - Server ID
 * @property {Role[]} roles - All roles of the server, as in RoleSelector. Empty while they are not loaded
 * @property {Channel[]} channels - Text channels, as in ChannelSelector. Empty while they are not loaded
 */
const props = defineProps({
  modelValue: {
    type: Array,
    required: true,
  },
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
})

const emit = defineEmits(['update:modelValue'])

const id = useId()

// The list from api/_guilds/live.js, or null while it is not loaded
const states = ref(null)
const loadError = ref('')

const editing = ref(null)
const platform = ref('twitch')
const typed = ref('')
const addError = ref('')
const nameInput = ref(null)

const isFull = computed(() => props.modelValue.length >= MAX_STREAMERS)

const keyOf = ({ platform, name }) => `${platform}/${name}`
const stateOf = streamer => states.value?.find(state => keyOf(state) === keyOf(streamer))
const displayName = streamer => stateOf(streamer)?.displayName ?? streamer.name
const nameOnPlatform = streamer =>
  `${displayName(streamer)} on ${PLATFORM_LABELS[streamer.platform]}`
const findIn = (list, wanted) => props[list].find(option => option.id === wanted)

const statusText = streamer => {
  if (!states.value) return ''
  const { state, title } = stateOf(streamer) ?? { state: 'unsaved' }
  const texts = {
    unsaved: 'Not saved yet',
    checking: 'Checking',
    offline: 'Offline',
    live: title ? `Live now: ${title}` : 'Live now',
  }
  return texts[state] ?? ''
}

const problems = streamer => {
  const label = PLATFORM_LABELS[streamer.platform]
  const problem = {
    notFound: 'Not found. Check the spelling, or remove it and paste the link.',
    limit: `The bot can't follow more ${label} channels right now.`,
    notSetUp: `${label} alerts aren't set up on this bot.`,
    failing: `${label} no longer knows this account. It may be deleted or banned.`,
  }[stateOf(streamer)?.state]
  const missing = PICKERS.filter(
    ({ field, list }) => streamer[field] && props[list].length > 0 && !findIn(list, streamer[field])
  ).map(({ noun }) => `Can't find the ${noun.toLowerCase()} for this streamer. It may be deleted.`)
  return [problem, ...missing].filter(Boolean)
}

// Stops the page from saving without a name that was typed but not added
watch([typed, platform], () => {
  addError.value = ''
  nameInput.value.setCustomValidity(
    typed.value.trim() ? 'Add this streamer first, or clear this field.' : ''
  )
})

const add = () => {
  const input = typed.value.trim()
  if (!input) return
  const name = parseStreamer(platform.value, input)
  const streamer = {
    platform: platform.value,
    name,
    channelId: null,
    message: null,
    roleId: null,
  }
  if (!name) {
    const label = PLATFORM_LABELS[platform.value]
    addError.value = `I couldn't find ${input} on ${label}. Check the spelling or paste the link.`
  } else if (props.modelValue.some(other => keyOf(other) === keyOf(streamer))) {
    addError.value = `You already follow ${nameOnPlatform(streamer)}.`
  } else {
    emit('update:modelValue', [...props.modelValue, streamer])
    typed.value = ''
  }
  nameInput.value.focus()
}

const update = (index, change) => {
  emit(
    'update:modelValue',
    props.modelValue.map((streamer, i) => (i === index ? { ...streamer, ...change } : streamer))
  )
}

const remove = async index => {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index)
  )
  // The focused button is gone
  await nextTick()
  nameInput.value.focus()
}

let timer = null
// Goes up with every load. An answer to an earlier one is out of date, so it is dropped
let latestLoad = 0

const stopLoading = () => {
  clearTimeout(timer)
  latestLoad++
}

const ask = async slowDownAt => {
  const thisLoad = latestLoad
  let loaded = null
  let problem = ''
  try {
    loaded = (await callApi(`/api/guilds/${props.guildId}/live`)).streamers
  } catch (err) {
    problem = err.message
  }
  if (thisLoad !== latestLoad) return
  states.value = loaded
  loadError.value = problem
  const isWaiting = loaded?.some(({ state }) => state === 'checking')
  // After a while the bot seems to be offline, so ask less often
  const delay = Date.now() < slowDownAt ? POLL_DELAY : POLL_OFFLINE_DELAY
  if (isWaiting) timer = setTimeout(() => ask(slowDownAt), delay)
}

/** Loads the states, and keeps asking if the bot is still looking up a streamer */
const load = () => {
  stopLoading()
  return ask(Date.now() + POLL_LIMIT)
}
defineExpose({ load })

const loadWhenVisible = () => {
  if (document.hidden) stopLoading()
  else load()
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
