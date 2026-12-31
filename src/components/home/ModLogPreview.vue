<template>
  <figure
    class="overflow-hidden rounded-2xl border border-line bg-card text-left"
    aria-label="Example of a #mod-logs channel: DestroyerBot records a message rook deleted, then looks up rook's Raider.IO score"
  >
    <figcaption
      class="flex h-12 items-center gap-2 border-b border-line px-4 text-sm font-medium sm:px-5"
    >
      <AppIcon name="hash" class="text-faint" />
      mod-logs
    </figcaption>

    <div class="space-y-6 py-5">
      <div class="flex gap-3 px-4 sm:px-5">
        <span :class="[avatar, 'bg-ink text-page']">DB</span>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium">DestroyerBot <span :class="time">9:41 PM</span></p>
          <div :class="[embed, 'border-[#ff0000]']">
            <p class="text-sm font-semibold">Message Deleted</p>
            <dl class="mt-3 grid grid-cols-[auto_auto_1fr] gap-3 sm:grid-cols-3">
              <div v-for="[name, value] in DELETED_FIELDS" :key="name">
                <dt :class="fieldName">{{ name }}</dt>
                <dd :class="fieldValue">{{ value }}</dd>
              </div>
              <div class="col-span-3">
                <dt :class="fieldName">Content</dt>
                <dd :class="fieldValue">im 3400 io, just invite me</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <div class="flex gap-3 px-4 sm:px-5">
        <span :class="[avatar, 'bg-ink text-page']">DB</span>
        <div class="min-w-0 flex-1">
          <p class="text-xs text-soft">
            nelly used <code class="font-mono text-ink">/rio character</code>
          </p>
          <p class="mt-1 text-sm font-medium">DestroyerBot <span :class="time">9:42 PM</span></p>
          <div :class="[embed, 'border-[#69ccf0]']">
            <p class="text-sm font-semibold">Rook - Area 52 (US)</p>
            <p class="mt-1 text-sm text-soft">Gnome Mage - Frost</p>
            <dl class="mt-3 grid grid-cols-[auto_auto_1fr] gap-3 sm:grid-cols-3">
              <div v-for="[name, value] in RIO_FIELDS" :key="name">
                <dt :class="fieldName">{{ name }}</dt>
                <dd :class="[fieldValue, 'tabular-nums']">{{ value }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <!-- Discord highlights a message that mentions you in amber -->
      <div class="flex gap-3 border-l-2 border-accent bg-accent/8 py-3 pr-4 pl-3.5 sm:pl-4.5">
        <span :class="[avatar, 'bg-[#2f6f6a] text-white']">M</span>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium">marrow <span :class="time">9:42 PM</span></p>
          <p class="mt-1 text-sm">
            <span class="rounded bg-accent/15 px-1 text-accent">@nelly</span> so, not 3400
          </p>
        </div>
      </div>
    </div>
  </figure>
</template>

<script setup>
/**
 * ModLogPreview component
 * Sample #mod-logs channel for the hero
 * Embed titles, fields and colors follow events/messageDelete.js and commands/games/rio.js in the bot repo
 */
import AppIcon from '@/components/ui/AppIcon.vue'

const avatar =
  'flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold select-none'
const time = 'ml-1 text-xs font-normal text-faint'
const embed = 'mt-2 rounded border-l-4 bg-raised p-4'
const fieldName = 'text-xs font-medium'
const fieldValue = 'mt-1 text-sm text-soft'

const DELETED_FIELDS = [
  ['Channel', '#general'],
  ['Author', 'rook'],
  ['Deleted By', 'Unknown'],
]

const RIO_FIELDS = [
  ['Overall Score', '1912'],
  ['DPS Score', '1912'],
  ['Healer Score', '0'],
]
</script>
