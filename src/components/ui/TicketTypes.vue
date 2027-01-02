<template>
  <fieldset class="min-w-0 space-y-2">
    <legend class="text-sm text-soft">Ticket types</legend>

    <p v-if="modelValue.length === 0" class="text-sm text-soft">
      No types yet. Members can only open tickets after you add one
    </p>
    <ul v-else class="space-y-2">
      <li
        v-for="(type, index) in modelValue"
        :key="type.id ?? index"
        class="space-y-4 rounded-lg border border-line bg-raised py-2 pr-2 pl-3"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div class="min-w-0 flex-1 basis-40">
            <p class="text-sm wrap-anywhere">{{ nameOf(type) }}</p>
            <p class="text-xs text-soft">
              {{ staffText(type) }}{{ type.id ? '' : ', not saved yet' }}
            </p>
            <p v-if="hasNoStaff(type)" class="mt-1 flex items-start gap-2 text-sm text-accent">
              <AppIcon name="warning" class="mt-0.5" />
              No staff role is left, so members can't open this type.
            </p>
          </div>
          <div class="flex gap-2">
            <button
              type="button"
              class="btn btn-secondary"
              :aria-expanded="editing === index"
              :aria-label="`Edit ${nameOf(type)}`"
              @click="editing = editing === index ? null : index"
            >
              {{ editing === index ? 'Close' : 'Edit' }}
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              :aria-label="`Remove ${nameOf(type)}`"
              @click="remove(index)"
            >
              Remove
            </button>
          </div>
        </div>

        <!-- Enter would save the whole page -->
        <div v-if="editing === index" class="space-y-4 pb-2" @keydown.enter="ignoreEnter">
          <div class="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <div class="space-y-2">
              <label :for="`${id}-name`" class="block text-sm text-soft">Name</label>
              <input
                :id="`${id}-name`"
                :ref="element => (nameInput = element)"
                :value="type.name"
                type="text"
                maxlength="80"
                required
                class="field"
                @input="update(index, { name: $event.target.value })"
              />
            </div>
            <div class="space-y-2">
              <label :for="`${id}-emoji`" class="block text-sm text-soft">Emoji</label>
              <input
                :id="`${id}-emoji`"
                :value="type.emoji ?? ''"
                type="text"
                class="field"
                :aria-describedby="`${id}-emoji-help`"
                @input="update(index, { emoji: $event.target.value || null })"
              />
            </div>
          </div>
          <p :id="`${id}-emoji-help`" class="text-xs text-faint">
            The emoji is optional. For one of this server, send
            <code class="font-mono text-soft">\:name:</code> in Discord and paste the result here
          </p>
          <div class="space-y-2">
            <label :for="`${id}-description`" class="block text-sm text-soft">Description</label>
            <input
              :id="`${id}-description`"
              :value="type.description"
              type="text"
              maxlength="100"
              class="field"
              :aria-describedby="`${id}-description-help`"
              @input="update(index, { description: $event.target.value })"
            />
            <p :id="`${id}-description-help`" class="text-xs text-faint">
              Optional. Members see it if there are several types
            </p>
          </div>
          <RoleSelector
            :model-value="type.staffRoleIds"
            :roles="roles"
            any
            :max="10"
            label="Staff roles"
            @update:model-value="staffRoleIds => update(index, { staffRoleIds })"
          />
        </div>
      </li>
    </ul>

    <button
      ref="addButton"
      type="button"
      class="btn btn-secondary"
      :disabled="modelValue.length >= MAX_TYPES"
      @click="add"
    >
      {{ modelValue.length >= MAX_TYPES ? 'Remove a type to add another' : 'Add a type' }}
    </button>
    <p class="text-xs text-faint">
      Members with a staff role can answer these tickets in Discord and on the Tickets page. If you
      remove a type, its open tickets stay open, and only managers can work on them
    </p>
  </fieldset>
</template>

<script setup>
/**
 * TicketTypes component
 * Adds, edits and removes what members can open a ticket about, and who answers. The changes are
 * saved with the settings form
 *
 * @example
 * <TicketTypes v-model="settings.tickets.types" :roles="roles" />
 */
import { nextTick, ref, useId } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import RoleSelector from '@/components/ui/RoleSelector.vue'

const MAX_TYPES = 10

/**
 * Component props
 * @typedef {Object} TicketType
 * @property {string} [id] - Set by the server when the type is saved
 * @property {string} name
 * @property {string} description
 * @property {string|null} emoji
 * @property {string[]} staffRoleIds
 *
 * @typedef {Object} Props
 * @property {TicketType[]} modelValue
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

const id = useId()

// The position of the type that is open, or null
const editing = ref(null)
const nameInput = ref(null)
const addButton = ref(null)

const nameOf = ({ emoji, name }) =>
  // An emoji of a server is text here, such as <:name:1>
  [emoji?.startsWith('<') ? null : emoji, name.trim() || 'New type'].filter(Boolean).join(' ')
const staffText = ({ staffRoleIds: { length } }) =>
  length === 1 ? '1 staff role' : `${length} staff roles`
const hasNoStaff = ({ id: typeId, staffRoleIds }) =>
  Boolean(typeId) &&
  props.roles.length > 0 &&
  !staffRoleIds.some(roleId => props.roles.some(role => role.id === roleId))

const ignoreEnter = event => {
  if (event.target.tagName === 'INPUT') event.preventDefault()
}

const update = (index, change) => {
  emit(
    'update:modelValue',
    props.modelValue.map((type, i) => (i === index ? { ...type, ...change } : type))
  )
}

const add = async () => {
  editing.value = props.modelValue.length
  emit('update:modelValue', [
    ...props.modelValue,
    { name: '', description: '', emoji: null, staffRoleIds: [] },
  ])
  await nextTick()
  nameInput.value.focus()
}

const remove = async index => {
  editing.value = null
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index)
  )
  // The focused button is gone
  await nextTick()
  addButton.value.focus()
}
</script>
