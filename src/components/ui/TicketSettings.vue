<template>
  <SettingCard
    title="Tickets"
    description="Members open a private ticket, and staff answer it in Discord or on the Tickets page"
  >
    <!-- The other role warnings are about giving out roles -->
    <p v-if="roleWarning && roles.length === 0" class="flex items-start gap-2 text-sm text-accent">
      <AppIcon name="warning" class="mt-0.5" />
      {{ roleWarning }}
    </p>
    <TicketTypes v-model="tickets.types" :roles="roles" />
    <ChannelSelector
      v-model="tickets.panelChannelId"
      :channels="channels"
      label="Channel for the panel"
      :warning="channelWarning"
    />
    <p class="text-xs text-faint">
      The panel is the message members click to open a ticket. Tickets become private threads in
      this channel. Anyone who can manage threads there can also see every ticket, so check who can
    </p>
    <div class="space-y-2">
      <label for="ticket-panel-title" class="block text-sm text-soft">Panel title</label>
      <input
        id="ticket-panel-title"
        v-model="tickets.panelTitle"
        type="text"
        maxlength="100"
        required
        class="field"
      />
    </div>
    <div class="space-y-2">
      <label for="ticket-panel-description" class="block text-sm text-soft">Panel text</label>
      <textarea
        id="ticket-panel-description"
        v-model="tickets.panelDescription"
        maxlength="2000"
        rows="3"
        class="field"
      ></textarea>
    </div>
    <TicketPanel ref="ticketPanel" :guild-id="guildId" :channels="channels" :unsaved="unsaved" />
    <ChannelSelector
      v-model="tickets.transcriptChannelId"
      :channels="channels"
      label="Channel for transcripts"
      :warning="channelWarning"
    />
    <p class="text-xs text-faint">
      The bot saves every message of a closed ticket there, so pick a private staff channel. Without
      a channel, nothing is saved
    </p>
    <div class="space-y-2">
      <label for="ticket-limit" class="block text-sm text-soft">Open tickets per member</label>
      <input
        id="ticket-limit"
        v-model.number="tickets.maxOpenPerMember"
        type="number"
        min="1"
        max="5"
        step="1"
        required
        class="field w-32"
      />
    </div>
    <div class="space-y-2">
      <label for="ticket-auto-close" class="block text-sm text-soft"
        >Close after days without a message</label
      >
      <input
        id="ticket-auto-close"
        v-model.number="tickets.autoCloseDays"
        type="number"
        min="0"
        max="30"
        step="1"
        required
        class="field w-32"
        aria-describedby="ticket-auto-close-help"
      />
      <p id="ticket-auto-close-help" class="text-xs text-faint">
        0 keeps tickets open. The member gets a warning 24 hours before, or 12 hours if you pick 1
        day
      </p>
    </div>
  </SettingCard>
</template>

<script setup>
/**
 * TicketSettings component
 * The ticket settings of a server. They are saved with the settings form. Call `load` after that, so
 * the page follows the bot while it updates the panel
 *
 * @example
 * <TicketSettings
 *   ref="ticketSettings"
 *   v-model="settings.tickets"
 *   :guild-id="guildId"
 *   :roles="roles"
 *   :channels="channels"
 *   :unsaved="false"
 * />
 */
import { ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import ChannelSelector from '@/components/ui/ChannelSelector.vue'
import SettingCard from '@/components/ui/SettingCard.vue'
import TicketPanel from '@/components/ui/TicketPanel.vue'
import TicketTypes from '@/components/ui/TicketTypes.vue'

/** The ticket section of the settings. Its fields change in place */
const tickets = defineModel({ type: Object, required: true })

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} guildId - Server ID
 * @property {Role[]} roles - All roles of the server, as in RoleSelector. Empty while they are not loaded
 * @property {Channel[]} channels - Text channels, as in ChannelSelector. Empty while they are not loaded
 * @property {boolean} unsaved - Whether there are changes to save first
 * @property {string} [roleWarning] - Why roles can't be picked
 * @property {string} [channelWarning] - Why channels can't be picked
 */
defineProps({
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
  unsaved: {
    type: Boolean,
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

const ticketPanel = ref(null)
defineExpose({ load: () => ticketPanel.value.load() })
</script>
