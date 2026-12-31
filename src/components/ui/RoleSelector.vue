<template>
  <div class="space-y-2">
    <label :for="inputId" class="block text-sm text-soft">{{ label }}</label>

    <ul v-if="modelValue.length" class="space-y-1">
      <li
        v-for="id in modelValue"
        :key="id"
        class="flex min-h-9 items-center gap-2 rounded-lg border border-line bg-raised pl-3 text-sm"
      >
        <span class="truncate">{{ roleName(id) }}</span>
        <span v-if="problem(id)" class="flex items-center gap-2 text-accent">
          <AppIcon name="warning" />
          {{ problem(id) }}
        </span>
        <button
          type="button"
          class="ml-auto flex size-9 shrink-0 items-center justify-center rounded-md text-soft transition-colors hover:text-ink"
          :aria-label="`Remove ${roleName(id)}`"
          @click="remove(id)"
        >
          <AppIcon name="x" />
        </button>
      </li>
    </ul>

    <select
      :id="inputId"
      class="field"
      :disabled="isFull || available.length === 0"
      @change="add($event.target)"
    >
      <option value="">{{ isFull ? `Remove a ${noun} to add another` : `Add a ${noun}` }}</option>
      <option v-for="role in available" :key="role.id" :value="role.id">{{ role.name }}</option>
    </select>
  </div>
</template>

<script setup>
/**
 * RoleSelector component
 * Picks up to 5 Discord roles. Offers only roles that the bot can give out and the user can pick
 * With `any` it offers everything in `roles`, which can then also be channels
 *
 * @example
 * <RoleSelector v-model="settings.autorole.roleIds" :roles="roles" label="Roles for new members" />
 * <RoleSelector v-model="ids" :roles="channels" any noun="channel" :max="25" label="Channels" />
 */
import { computed, useId } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * Component props
 * @typedef {Object} Role
 * @property {string} id - Role ID
 * @property {string} name - Role name
 * @property {boolean} botCanGive - Whether the bot can give out this role
 * @property {boolean} userCanPick - Whether the role is below the user's highest role
 *
 * @typedef {Object} Props
 * @property {string[]} modelValue - Selected role IDs
 * @property {Role[]} roles - All roles of the server. Empty while they are not loaded
 * @property {string} label - Label text
 * @property {number} [max=5] - Most roles that fit
 * @property {boolean} [any=false] - Offer every role, for lists of roles the bot does not give out
 * @property {string} [noun='role'] - What one entry is called
 */
const props = defineProps({
  modelValue: {
    type: Array,
    required: true,
  },
  roles: {
    type: Array,
    required: true,
  },
  label: {
    type: String,
    required: true,
  },
  max: {
    type: Number,
    default: 5,
  },
  any: {
    type: Boolean,
    default: false,
  },
  noun: {
    type: String,
    default: 'role',
  },
})

const emit = defineEmits(['update:modelValue'])

const inputId = useId()

const isFull = computed(() => props.modelValue.length >= props.max)
const available = computed(() =>
  props.roles.filter(
    role =>
      (props.any || (role.botCanGive && role.userCanPick)) && !props.modelValue.includes(role.id)
  )
)

const findRole = id => props.roles.find(role => role.id === id)
const roleName = id =>
  findRole(id)?.name ?? `${props.noun[0].toUpperCase()}${props.noun.slice(1)} ${id}`

const problem = id => {
  if (props.roles.length === 0) return ''
  const role = findRole(id)
  if (!role) return 'Deleted'
  return props.any || role.botCanGive ? '' : "The bot can't give out this role"
}

const add = select => {
  emit('update:modelValue', [...props.modelValue, select.value])
  select.value = ''
}

const remove = id => {
  emit(
    'update:modelValue',
    props.modelValue.filter(other => other !== id)
  )
}
</script>
