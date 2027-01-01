<template>
  <SettingCard
    title="Live alerts"
    description="Tell members when a streamer goes live on Twitch, Kick or YouTube"
  >
    <div class="flex items-center justify-between gap-4">
      <span class="text-sm">Post live alerts</span>
      <ToggleSwitch v-model="live.enabled" aria-label="Post live alerts" />
    </div>
    <ChannelSelector
      v-model="live.channelId"
      :channels="channels"
      label="Channel for live alerts"
      :warning="channelWarning"
    />
    <div class="space-y-2">
      <label for="live-message" class="block text-sm text-soft">Alert message</label>
      <textarea
        id="live-message"
        v-model="live.message"
        placeholder="{streamer} is live on {platform}!"
        maxlength="1000"
        required
        class="field"
        rows="3"
        aria-describedby="live-message-help"
      ></textarea>
      <p id="live-message-help" class="text-xs text-faint">
        Fills in <code v-pre class="font-mono text-soft">{streamer}</code>,
        <code v-pre class="font-mono text-soft">{title}</code>,
        <code v-pre class="font-mono text-soft">{game}</code>,
        <code v-pre class="font-mono text-soft">{platform}</code> and
        <code v-pre class="font-mono text-soft">{url}</code>
      </p>
    </div>
    <!-- The other role warnings are about giving out roles, and the bot only pings this one -->
    <p v-if="roleWarning && roles.length === 0" class="flex items-start gap-2 text-sm text-accent">
      <AppIcon name="warning" class="mt-0.5" />
      {{ roleWarning }}
    </p>
    <RoleSelector
      :model-value="live.roleId ? [live.roleId] : []"
      :roles="roles"
      any
      :max="1"
      label="Role to ping"
      @update:model-value="([roleId = null]) => (live.roleId = roleId)"
    />
    <div class="space-y-2">
      <label for="live-on-end" class="block text-sm text-soft">When the stream ends</label>
      <select id="live-on-end" v-model="live.onEnd" class="field">
        <option value="edit">Change the alert to say it ended</option>
        <option value="delete">Delete the alert</option>
      </select>
    </div>
    <LiveStreamers
      ref="liveStreamers"
      v-model="live.streamers"
      :guild-id="guildId"
      :roles="roles"
      :channels="channels"
    />
  </SettingCard>
</template>

<script setup>
/**
 * LiveSettings component
 * The live alerts of a server. They are saved with the settings form. Call `load` after that, so the
 * list follows the bot while it looks up new streamers
 *
 * @example
 * <LiveSettings
 *   ref="liveSettings"
 *   v-model="settings.live"
 *   :guild-id="guildId"
 *   :roles="roles"
 *   :channels="channels"
 * />
 */
import { ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import ChannelSelector from '@/components/ui/ChannelSelector.vue'
import LiveStreamers from '@/components/ui/LiveStreamers.vue'
import RoleSelector from '@/components/ui/RoleSelector.vue'
import SettingCard from '@/components/ui/SettingCard.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'

/** The live section of the settings. Its fields change in place */
const live = defineModel({ type: Object, required: true })

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} guildId - Server ID
 * @property {Role[]} roles - All roles of the server, as in RoleSelector. Empty while they are not loaded
 * @property {Channel[]} channels - Text channels, as in ChannelSelector. Empty while they are not loaded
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
  roleWarning: {
    type: String,
    default: '',
  },
  channelWarning: {
    type: String,
    default: '',
  },
})

const liveStreamers = ref(null)
defineExpose({ load: () => liveStreamers.value.load() })
</script>
