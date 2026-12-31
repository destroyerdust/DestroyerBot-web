<template>
  <form
    class="space-y-4"
    :inert="busy"
    :aria-label="`Change ${memberName}`"
    @submit.prevent="$emit('change', { operation, unit, amount })"
    @keydown.esc="$emit('cancel')"
  >
    <div class="grid gap-4 sm:grid-cols-3">
      <div class="space-y-2">
        <label for="member-xp-operation" class="block text-sm text-soft">Change</label>
        <select id="member-xp-operation" ref="firstField" v-model="operation" class="field">
          <option value="add">Add</option>
          <option value="remove">Remove</option>
          <option value="set">Set to</option>
        </select>
      </div>
      <div class="space-y-2">
        <label for="member-xp-amount" class="block text-sm text-soft">Amount</label>
        <input
          id="member-xp-amount"
          v-model.number="amount"
          type="number"
          :min="operation === 'set' ? 0 : 1"
          :max="most"
          step="1"
          required
          class="field"
          aria-describedby="member-xp-help"
        />
      </div>
      <div class="space-y-2">
        <label for="member-xp-unit" class="block text-sm text-soft">Unit</label>
        <select id="member-xp-unit" v-model="unit" class="field">
          <option value="xp">XP</option>
          <option value="levels">Levels</option>
        </select>
      </div>
    </div>
    <p id="member-xp-help" class="text-xs text-faint">
      <template v-if="unit === 'levels'"
        >The member lands at the start of the new level. The highest level you can give is
        {{ maxLevel }}.
      </template>
      Reward roles can take a moment to change
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <button type="submit" class="btn btn-primary" :disabled="busy">Save</button>
      <button type="button" class="btn btn-secondary" :disabled="busy" @click="$emit('cancel')">
        Cancel
      </button>
      <button
        type="button"
        class="btn btn-secondary sm:ml-auto"
        :disabled="busy"
        @click="$emit('reset')"
      >
        Reset XP
      </button>
    </div>
  </form>
</template>

<script setup>
/**
 * MemberXpForm component
 * Asks how to change the XP or level of one member. The page sends the change
 *
 * @example
 * <MemberXpForm member-name="Ann" :max-level="500" :busy="busy" @change="save" />
 */
import { computed, onMounted, ref } from 'vue'

/** The most the server accepts for each unit */
const MOST = { xp: 1_000_000_000, levels: 838 }

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} memberName - Who is being changed
 * @property {number} maxLevel - Highest level a manager can give in this server
 * @property {boolean} busy - Whether a change is being saved
 */
const props = defineProps({
  memberName: {
    type: String,
    required: true,
  },
  maxLevel: {
    type: Number,
    required: true,
  },
  busy: {
    type: Boolean,
    default: false,
  },
})

defineEmits(['change', 'reset', 'cancel'])

const operation = ref('add')
const unit = ref('xp')
const amount = ref('')
const firstField = ref(null)

const most = computed(() =>
  unit.value === 'levels' && operation.value === 'set' ? props.maxLevel : MOST[unit.value]
)

onMounted(() => firstField.value.focus())
</script>
