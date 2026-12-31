<template>
  <header class="border-b border-line bg-deep">
    <div class="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
      <RouterLink to="/" class="font-semibold">DestroyerBot</RouterLink>
      <button
        @click="$emit('logout')"
        :disabled="loggingOut"
        class="text-sm text-soft transition-colors hover:text-ink disabled:opacity-50"
      >
        {{ loggingOut ? 'Logging out' : 'Log out' }}
      </button>
    </div>
  </header>
</template>

<script setup>
/**
 * AppHeader component
 * Top bar shared by the signed-in pages
 */
defineProps({
  loggingOut: {
    type: Boolean,
    default: false,
  },
})

defineEmits(['logout'])
</script>
