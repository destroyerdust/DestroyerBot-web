<template>
  <section class="mx-auto flex min-h-svh max-w-7xl flex-col px-4 sm:px-6 lg:px-8">
    <header class="flex h-16 shrink-0 items-center justify-between">
      <span class="text-lg font-semibold">DestroyerBot</span>
      <nav class="flex items-center gap-6 text-sm text-soft" aria-label="Main">
        <a href="#commands" class="transition-colors hover:text-ink">Commands</a>
        <a
          href="https://github.com/destroyerdust/DestroyerBot"
          target="_blank"
          rel="noopener noreferrer"
          class="transition-colors hover:text-ink"
          >GitHub</a
        >
      </nav>
    </header>

    <div
      class="grid flex-1 items-center gap-12 pt-12 pb-16 lg:grid-cols-[5fr_6fr] lg:gap-16 lg:pt-4 lg:pb-20"
    >
      <div class="animate-rise">
        <h1
          class="text-4xl leading-[1.08] font-medium tracking-tight text-balance sm:text-5xl lg:text-6xl"
        >
          Deleted messages leave a record
        </h1>
        <p class="mt-6 max-w-lg text-lg text-soft">
          DestroyerBot logs message activity in your Discord server, limits commands by role and
          welcomes new members. It also looks up Raider.IO scores, Pokémon cards and the weather.
        </p>
        <div class="mt-8 flex flex-col gap-3 sm:flex-row">
          <a :href="discordAuthUrl" class="btn btn-lg btn-discord">
            <AppIcon name="discord" class="size-5" />
            Log in with Discord
          </a>
          <a href="#commands" class="btn btn-lg btn-secondary">Browse commands</a>
        </div>
        <p v-if="$route.query.login === 'failed'" role="alert" class="mt-4 text-sm text-negative">
          Your login wasn't completed. You can try again.
        </p>
      </div>

      <ModLogPreview class="animate-rise [animation-delay:60ms]" />
    </div>
  </section>
</template>

<script setup>
import { useAuth } from '@/composables/useAuth.js'
import AppIcon from '@/components/ui/AppIcon.vue'
import ModLogPreview from '@/components/home/ModLogPreview.vue'

/**
 * Hero component for the landing page
 * Headline, Discord login and a sample of what the bot posts
 */
const { discordAuthUrl } = useAuth()
</script>
