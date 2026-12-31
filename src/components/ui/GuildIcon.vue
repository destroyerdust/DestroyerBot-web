<template>
  <span
    class="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-raised font-medium text-soft"
  >
    <img
      v-if="guild.icon"
      :src="`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`"
      alt=""
      class="size-full object-cover"
    />
    <template v-else>{{ guild.name.charAt(0).toUpperCase() }}</template>
  </span>
</template>

<script setup>
/**
 * GuildIcon component
 * Discord server icon, or the first letter of its name when it has none
 */
defineProps({
  guild: {
    type: Object,
    required: true,
  },
})
</script>
