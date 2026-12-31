<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="ariaLabel"
    :disabled="disabled"
    @click="toggle"
    :class="[
      'relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40',
      modelValue ? 'bg-accent' : 'bg-[#6b6b70]',
    ]"
  >
    <span
      :class="[
        'absolute top-1 left-1 size-4 rounded-full transition-[background-color,transform]',
        modelValue ? 'translate-x-4 bg-page' : 'bg-white',
      ]"
    ></span>
  </button>
</template>

<script setup>
/**
 * ToggleSwitch component
 * Reusable accessible toggle switch with v-model support
 *
 * @example
 * <ToggleSwitch
 *   v-model="enabled"
 *   aria-label="Enable feature"
 * />
 */
/**
 * Component props
 * @typedef {Object} Props
 * @property {boolean} modelValue - Current toggle state (v-model)
 * @property {boolean} [disabled=false] - Whether toggle is disabled
 * @property {string} [ariaLabel] - Accessibility label for screen readers
 */
const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  ariaLabel: {
    type: String,
    default: undefined,
  },
})

/**
 * Component events
 */
const emit = defineEmits(['update:modelValue'])

/**
 * Toggle the switch state
 */
const toggle = () => {
  if (!props.disabled) {
    emit('update:modelValue', !props.modelValue)
  }
}
</script>
