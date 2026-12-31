<template>
  <section class="grid gap-6 border-t border-line py-8 lg:grid-cols-[20rem_1fr] lg:gap-12">
    <div>
      <h2 class="text-base font-medium">
        {{ title }}
        <span v-if="comingSoon" class="ml-2 text-xs font-normal text-faint">Coming soon</span>
      </h2>
      <p v-if="description" class="mt-1 text-sm text-soft">{{ description }}</p>
    </div>
    <div class="max-w-2xl min-w-0 space-y-4">
      <slot></slot>
    </div>
  </section>
</template>

<script setup>
/**
 * SettingCard component
 * One settings section: title and description on the left, controls on the right
 *
 * @example
 * <SettingCard title="Logging" description="Record message activity in a channel">
 *   <div>Settings content here</div>
 * </SettingCard>
 */
defineProps({
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    default: undefined,
  },
  comingSoon: {
    type: Boolean,
    default: false,
  },
})
</script>
