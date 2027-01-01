<template>
  <SettingCard title="Giveaway settings" description="Who can run giveaways in Discord">
    <p v-if="roleWarning" class="flex items-start gap-2 text-sm text-accent">
      <AppIcon name="warning" class="mt-0.5" />
      {{ roleWarning }}
    </p>
    <RoleSelector
      v-model="giveaway.hostRoleIds"
      :roles="roles"
      any
      :max="25"
      label="Roles that can run giveaways"
    />
    <p class="text-xs text-faint">
      These roles can use <code class="font-mono text-soft">/giveaway</code> in Discord, but not
      this page. Members with Manage Server can use both
    </p>
    <div class="flex items-center justify-between gap-4">
      <span class="text-sm">Also send winners a direct message</span>
      <ToggleSwitch v-model="giveaway.dmWinners" aria-label="Also send winners a direct message" />
    </div>
  </SettingCard>
</template>

<script setup>
/**
 * GiveawaySettings component
 * The giveaway settings of a server. They are saved with the settings form
 *
 * @example
 * <GiveawaySettings v-model="settings.giveaway" :roles="roles" :role-warning="roleWarning" />
 */
import AppIcon from '@/components/ui/AppIcon.vue'
import RoleSelector from '@/components/ui/RoleSelector.vue'
import SettingCard from '@/components/ui/SettingCard.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'

/** The giveaway section of the settings. Its fields change in place */
const giveaway = defineModel({ type: Object, required: true })

/**
 * Component props
 * @typedef {Object} Props
 * @property {Role[]} roles - All roles of the server, as in RoleSelector. Empty while they are not loaded
 * @property {string} [roleWarning] - Why roles can't be picked
 */
defineProps({
  roles: {
    type: Array,
    required: true,
  },
  roleWarning: {
    type: String,
    default: '',
  },
})
</script>
