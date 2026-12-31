<template>
  <section class="border-t border-line">
    <div
      class="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[5fr_6fr] lg:gap-16 lg:px-8 lg:py-24"
    >
      <div>
        <h2 class="section-title">A personal bot with its source open</h2>
        <div class="mt-6 max-w-lg space-y-4 text-soft">
          <p>
            DestroyerBot started as one person's Discord bot. It covers the everyday server jobs,
            like logs, welcome messages and who may run which command, and the things a gaming group
            looks up all night.
          </p>
          <p>
            It works across several servers at once, and each one keeps its own settings. The code
            is on GitHub if you want to see exactly what it does.
          </p>
        </div>
      </div>

      <dl class="text-sm">
        <div
          v-for="[term, detail] in FACTS"
          :key="term"
          class="grid grid-cols-[8rem_1fr] gap-4 border-b border-line py-4 first:pt-0 sm:grid-cols-[12rem_1fr]"
        >
          <dt class="text-faint">{{ term }}</dt>
          <dd>{{ detail }}</dd>
        </div>
        <div
          class="grid grid-cols-[8rem_1fr] gap-4 border-b border-line py-4 sm:grid-cols-[12rem_1fr]"
        >
          <dt class="text-faint">Source</dt>
          <dd>
            <a
              href="https://github.com/destroyerdust/DestroyerBot"
              target="_blank"
              rel="noopener noreferrer"
              class="underline decoration-faint underline-offset-4 transition-colors hover:text-accent"
              >destroyerdust/DestroyerBot</a
            >
          </dd>
        </div>
        <div class="grid grid-cols-[8rem_1fr] gap-4 py-4 sm:grid-cols-[12rem_1fr]">
          <dt class="text-faint">Discord invite</dt>
          <dd class="text-soft">Coming soon</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<script setup>
/**
 * AboutBot component
 * What the bot is, what it runs on and where to find the source
 */
const FACTS = [
  ['Library', 'Discord.js v14'],
  ['Runtime', 'Node.js'],
  ['Looks things up in', 'Raider.IO, Pokémon TCG, Pirate Weather'],
]
</script>
