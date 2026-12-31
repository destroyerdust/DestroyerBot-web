<template>
  <fieldset class="space-y-2">
    <legend class="text-sm text-soft">Role rewards</legend>

    <ul v-if="modelValue.length" class="space-y-2">
      <li v-for="(reward, index) in modelValue" :key="index" class="space-y-1">
        <div class="flex items-center gap-2">
          <input
            :value="reward.level"
            type="number"
            min="1"
            max="500"
            step="1"
            required
            placeholder="Level"
            class="field w-24 shrink-0"
            :aria-label="`Level for reward ${index + 1}`"
            @change="update(index, { level: $event.target.value && Number($event.target.value) })"
          />
          <select
            :value="reward.roleId"
            required
            class="field min-w-0"
            :aria-label="`Role for reward ${index + 1}`"
            @change="update(index, { roleId: $event.target.value })"
          >
            <option value="" disabled>Pick a role</option>
            <option v-for="role in optionsFor(reward.roleId)" :key="role.id" :value="role.id">
              {{ role.name }}
            </option>
          </select>
          <button
            type="button"
            class="flex size-9 shrink-0 items-center justify-center rounded-md text-soft transition-colors hover:text-ink"
            :aria-label="`Remove reward ${index + 1}`"
            @click="remove(index)"
          >
            <AppIcon name="x" />
          </button>
        </div>
        <p v-if="problem(reward.roleId)" class="flex items-center gap-2 text-sm text-accent">
          <AppIcon name="warning" />
          {{ problem(reward.roleId) }}
        </p>
      </li>
    </ul>

    <button type="button" class="btn btn-secondary" :disabled="isFull" @click="add">
      {{ isFull ? 'Remove a reward to add another' : 'Add a reward' }}
    </button>
  </fieldset>
</template>

<script setup>
/**
 * RewardSelector component
 * Links up to 25 levels to a Discord role. Offers only roles that the bot can give out and the user can pick
 *
 * @example
 * <RewardSelector v-model="settings.leveling.rewards" :roles="roles" />
 */
import { computed } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'

const MAX_REWARDS = 25

/**
 * Component props
 * @typedef {Object} Props
 * @property {Array<{level: number, roleId: string}>} modelValue - Rewards. A new row starts with empty values
 * @property {Role[]} roles - All roles of the server, as in RoleSelector. Empty while they are not loaded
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
})

const emit = defineEmits(['update:modelValue'])

const isFull = computed(() => props.modelValue.length >= MAX_REWARDS)

const findRole = id => props.roles.find(role => role.id === id)

/** A role that is already linked stays in the list, so its row never looks empty. */
const optionsFor = id => {
  const options = props.roles.filter(
    role => role.id === id || (role.botCanGive && role.userCanPick)
  )
  return id && !findRole(id) ? [{ id, name: `Role ${id}` }, ...options] : options
}

const problem = id => {
  if (!id || props.roles.length === 0) return ''
  const role = findRole(id)
  if (!role) return 'This role was deleted'
  return role.botCanGive ? '' : "The bot can't give out this role"
}

const add = () => emit('update:modelValue', [...props.modelValue, { level: '', roleId: '' }])

const update = (index, change) => {
  emit(
    'update:modelValue',
    props.modelValue.map((reward, i) => (i === index ? { ...reward, ...change } : reward))
  )
}

const remove = index => {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index)
  )
}
</script>
