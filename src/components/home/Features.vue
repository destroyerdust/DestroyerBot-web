<template>
  <section class="border-t border-line">
    <div class="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <h2 class="section-title">What it does in a server</h2>

      <ul class="mt-12">
        <li
          v-for="feature in FEATURES"
          :key="feature.title"
          class="grid gap-3 border-t border-line py-6 lg:grid-cols-[16rem_1fr_minmax(0,26rem)] lg:gap-12"
        >
          <h3 class="text-lg font-medium">{{ feature.title }}</h3>
          <p class="max-w-xl text-soft">{{ feature.text }}</p>
          <p class="font-mono text-sm leading-6 lg:text-right">
            {{ feature.command }}
            <span class="text-accent">{{ feature.argument }}</span>
          </p>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup>
/**
 * Features component
 * Each feature next to the slash command that runs it
 */
const FEATURES = [
  {
    title: 'Message logging',
    text: 'Posts created and deleted messages to a channel you pick, and checks the audit log for who removed them.',
    command: '/log channel set',
    argument: '#mod-logs',
  },
  {
    title: 'Command permissions',
    text: 'Limit a command to one role, or switch it off for the whole server.',
    command: '/permission set clean',
    argument: '@Moderator',
  },
  {
    title: 'Game lookups',
    text: 'Raider.IO scores for characters and guilds, this week’s Mythic+ affixes, and Pokémon cards by name or at random.',
    command: '/rio character',
    argument: 'Area 52 Rook',
  },
  {
    title: 'Server details',
    text: 'Member counts, channels, roles and features in one reply. The same goes for a single user, role or channel.',
    command: '/role-info',
    argument: '@Moderator',
  },
]
</script>
