<template>
  <div class="space-y-2">
    <div role="status" class="text-sm">
      <p v-if="!panel && !loadError" class="text-soft">Checking the panel</p>
      <template v-else-if="panel">
        <p v-if="panel.isPending" class="text-soft">The bot is updating the panel</p>
        <p v-else-if="panel.messageId" class="text-soft">
          <a
            :href="`https://discord.com/channels/${guildId}/${panel.channelId}/${panel.messageId}`"
            target="_blank"
            rel="noopener noreferrer"
            class="underline hover:text-ink"
            >Posted in {{ channelName }}</a
          >
        </p>
        <p v-else class="text-soft">Not posted</p>
        <p v-if="panel.problem" class="mt-1 flex items-start gap-2 wrap-anywhere text-accent">
          <AppIcon name="warning" class="mt-0.5" />
          {{ panel.problem }}
        </p>
      </template>
    </div>
    <p v-if="loadError" role="alert" class="flex items-start gap-2 text-sm text-accent">
      <AppIcon name="warning" class="mt-0.5" />
      {{ loadError }}
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <!-- aria-disabled keeps the focus on the button while the bot works -->
      <button
        type="button"
        class="btn btn-secondary aria-disabled:opacity-50"
        :aria-disabled="isLocked"
        aria-describedby="ticket-panel-help"
        @click="isLocked || post()"
      >
        {{ panel?.messageId ? 'Update panel' : 'Post panel' }}
      </button>
      <p id="ticket-panel-help" class="text-xs text-faint">
        {{
          unsaved
            ? 'Save your changes first. That also updates the panel'
            : 'Saving a change updates the panel too. Use this if someone deleted it'
        }}
      </p>
    </div>
  </div>
</template>

<script setup>
/**
 * TicketPanel component
 * Shows whether the message that members click is posted, and asks the bot to post it. Call `load`
 * after the settings are saved, so the page follows the bot while it updates the message
 *
 * @example
 * <TicketPanel ref="ticketPanel" :guild-id="guildId" :channels="channels" :unsaved="false" />
 */
import { computed, ref } from 'vue'
import { useNotification } from '@/composables/useNotification.js'
import { usePolling } from '@/composables/usePolling.js'
import { NOTIFICATION_DURATION } from '@/utils/animations.js'
import { callApi } from '@/utils/callApi.js'
import { getPanelDelay } from '@/utils/ticketPanelPolling.js'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} guildId - Server ID
 * @property {Channel[]} channels - Text channels, as in ChannelSelector
 * @property {boolean} unsaved - Whether the page has ticket settings that are not saved
 */
const props = defineProps({
  guildId: {
    type: String,
    required: true,
  },
  channels: {
    type: Array,
    required: true,
  },
  unsaved: {
    type: Boolean,
    required: true,
  },
})

const { showNotification } = useNotification()

// The response of api/_guilds/ticketPanel.js, or null while it is not loaded
const panel = ref(null)
const loadError = ref('')
const busy = ref(false)

const isLocked = computed(() => busy.value || props.unsaved || Boolean(panel.value?.isPending))
const channelName = computed(() => {
  const channel = props.channels.find(({ id }) => id === panel.value.channelId)
  return channel ? `#${channel.name}` : 'a channel'
})

const endpoint = `/api/guilds/${props.guildId}/ticket-panel`

const { reload: load } = usePolling(async isCurrent => {
  try {
    const loaded = await callApi(endpoint)
    if (!isCurrent()) return null
    panel.value = loaded
    loadError.value = ''
    return getPanelDelay(loaded)
  } catch (err) {
    if (isCurrent()) loadError.value = err.message
    return null
  }
})
defineExpose({ load })

const post = async () => {
  busy.value = true
  try {
    await callApi(endpoint, {})
    await load()
  } catch (err) {
    showNotification(err.message, 'error', NOTIFICATION_DURATION.LONG)
  } finally {
    busy.value = false
  }
}
</script>
