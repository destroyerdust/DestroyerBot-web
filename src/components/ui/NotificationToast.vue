<template>
  <transition
    enter-active-class="transition-[opacity,transform] duration-200"
    enter-from-class="translate-y-2 opacity-0"
    leave-active-class="transition-[opacity,transform] duration-150"
    leave-to-class="translate-y-2 opacity-0"
  >
    <div v-if="notification.show" :class="containerClass">
      <div
        role="status"
        class="flex items-start gap-3 rounded-xl border border-line bg-raised p-4 shadow-lg shadow-black/40"
      >
        <AppIcon :name="notification.type" :class="['mt-0.5', ICON_COLORS[notification.type]]" />
        <p class="flex-1 text-sm">{{ notification.message }}</p>
        <button
          @click="hideNotification"
          class="rounded text-soft transition-colors hover:text-ink"
          aria-label="Close notification"
        >
          <AppIcon name="x" class="mt-0.5" />
        </button>
      </div>
    </div>
  </transition>
</template>

<script setup>
/**
 * NotificationToast component
 * Global notification display with transitions
 *
 * @example
 * <NotificationToast />
 *
 * // In your component:
 * const { showNotification } = useNotification()
 * showNotification('Success!', 'success')
 */
import { computed } from 'vue'
import { useNotification } from '@/composables/useNotification.js'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * Component props
 * @typedef {Object} Props
 * @property {'top-right'|'top-center'|'top-left'|'bottom-right'|'bottom-center'|'bottom-left'} [position='top-right'] - Toast position
 */
const props = defineProps({
  position: {
    type: String,
    default: 'top-right',
    validator: value =>
      [
        'top-right',
        'top-center',
        'top-left',
        'bottom-right',
        'bottom-center',
        'bottom-left',
      ].includes(value),
  },
})

const { notification, hideNotification } = useNotification()

/**
 * Compute container position classes
 */
const containerClass = computed(() => {
  const base = 'fixed z-50 w-[calc(100%-2rem)] max-w-sm'
  const positions = {
    'top-right': 'top-20 right-4',
    'top-center': 'top-20 left-1/2 -translate-x-1/2',
    'top-left': 'top-20 left-4',
    'bottom-right': 'bottom-4 right-4',
    'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2',
    'bottom-left': 'bottom-4 left-4',
  }
  return `${base} ${positions[props.position] || positions['top-right']}`
})

const ICON_COLORS = {
  success: 'text-positive',
  error: 'text-negative',
  info: 'text-soft',
  warning: 'text-accent',
}
</script>
