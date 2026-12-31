<template>
  <div class="space-y-2">
    <label v-if="label" :for="inputId" class="block text-sm text-soft">{{ label }}</label>

    <p v-if="warning" class="flex items-start gap-2 text-sm text-accent">
      <AppIcon name="warning" class="mt-0.5" />
      {{ warning }}
    </p>

    <div class="relative">
      <AppIcon
        name="hash"
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
      />
      <input
        :id="inputId"
        v-model="searchQuery"
        @focus="handleFocus"
        @blur="handleBlur"
        @input="showDropdown = true"
        @keydown.down.prevent="navigateDown"
        @keydown.up.prevent="navigateUp"
        @keydown.enter.prevent="selectHighlighted"
        @keydown.esc="closeDropdown"
        type="text"
        autocomplete="off"
        :placeholder="placeholder"
        :disabled="disabled || channels.length === 0"
        :aria-expanded="showDropdown"
        :aria-controls="dropdownId"
        role="combobox"
        class="field px-9"
      />
      <button
        v-if="selectedChannel"
        @click="clearSelection"
        class="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-soft transition-colors hover:text-ink"
        aria-label="Clear channel"
        type="button"
      >
        <AppIcon name="x" />
      </button>

      <div
        v-if="showDropdown && filteredChannels.length > 0"
        :id="dropdownId"
        role="listbox"
        class="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-line bg-raised p-1"
      >
        <button
          v-for="(channel, index) in filteredChannels"
          :key="channel.id"
          @mousedown.prevent="selectChannel(channel)"
          @mouseenter="highlightedIndex = index"
          :class="[
            'flex h-8 w-full items-center gap-2 rounded px-2 text-left text-sm',
            highlightedIndex === index && 'bg-[#323235]',
          ]"
          role="option"
          :aria-selected="channel.id === modelValue"
          type="button"
        >
          <AppIcon name="hash" class="text-soft" />
          <span class="truncate">{{ channel.name }}</span>
          <AppIcon v-if="channel.id === modelValue" name="check" class="ml-auto text-accent" />
        </button>
      </div>
    </div>

    <p v-if="!selectedChannel" class="text-xs text-faint">No channel selected</p>
  </div>
</template>

<script setup>
/**
 * ChannelSelector component
 * Searchable dropdown for Discord channel selection
 *
 * @example
 * <ChannelSelector
 *   v-model="settings.logs.channelId"
 *   :channels="channels"
 *   label="Log Channel"
 *   warning="Rate limited by Discord"
 * />
 */
import { ref, computed, watch } from 'vue'
import { DROPDOWN_TIMING } from '@/utils/animations.js'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * Component props
 * @typedef {Object} Channel
 * @property {string} id - Channel ID
 * @property {string} name - Channel name
 *
 * @typedef {Object} Props
 * @property {string|null} modelValue - Selected channel ID
 * @property {Channel[]} channels - Available channels
 * @property {boolean} [disabled=false] - Disabled state
 * @property {string} [label] - Label text
 * @property {string} [placeholder='Select a channel'] - Input placeholder
 * @property {string} [warning] - Warning message
 */
const props = defineProps({
  modelValue: {
    type: [String, null],
    default: null,
  },
  channels: {
    type: Array,
    required: true,
    validator: value => value.every(ch => ch.id && ch.name),
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  label: {
    type: String,
    default: undefined,
  },
  placeholder: {
    type: String,
    default: 'Select a channel',
  },
  warning: {
    type: String,
    default: undefined,
  },
})

const emit = defineEmits(['update:modelValue'])

// Component state
const searchQuery = ref('')
const showDropdown = ref(false)
const highlightedIndex = ref(0)
const dropdownId = `channel-dropdown-${Math.random().toString(36).substr(2, 9)}`
const inputId = `${dropdownId}-input`

/**
 * Get selected channel object
 */
const selectedChannel = computed(() => {
  if (!props.modelValue) return null
  return props.channels.find(ch => ch.id === props.modelValue)
})

/**
 * Filter channels based on search query
 */
const filteredChannels = computed(() => {
  if (!searchQuery.value) return props.channels
  return props.channels.filter(channel =>
    channel.name.toLowerCase().includes(searchQuery.value.toLowerCase())
  )
})

/**
 * Handle input focus
 */
const handleFocus = () => {
  showDropdown.value = true
  highlightedIndex.value = 0
}

/**
 * Handle input blur with delay for click handling
 */
const handleBlur = () => {
  setTimeout(() => {
    showDropdown.value = false
  }, DROPDOWN_TIMING.CLOSE_DELAY)
}

/**
 * Close dropdown
 */
const closeDropdown = () => {
  showDropdown.value = false
}

/**
 * Navigate down in dropdown
 */
const navigateDown = () => {
  if (highlightedIndex.value < filteredChannels.value.length - 1) {
    highlightedIndex.value++
  }
}

/**
 * Navigate up in dropdown
 */
const navigateUp = () => {
  if (highlightedIndex.value > 0) {
    highlightedIndex.value--
  }
}

/**
 * Select highlighted channel
 */
const selectHighlighted = () => {
  if (filteredChannels.value[highlightedIndex.value]) {
    selectChannel(filteredChannels.value[highlightedIndex.value])
  }
}

/**
 * Select a channel
 * @param {Channel} channel - Channel to select
 */
const selectChannel = channel => {
  emit('update:modelValue', channel.id)
  searchQuery.value = channel.name
  showDropdown.value = false
}

/**
 * Clear channel selection
 */
const clearSelection = () => {
  emit('update:modelValue', null)
  searchQuery.value = ''
}

/**
 * Initialize search query with selected channel name
 */
const initializeSearchQuery = () => {
  searchQuery.value = selectedChannel.value?.name ?? ''
}

// Initialize on mount
initializeSearchQuery()

// Watch for external changes to modelValue and channels
watch([() => props.modelValue, () => props.channels], () => {
  initializeSearchQuery()
})
</script>
