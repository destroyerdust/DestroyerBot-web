<template>
  <article class="flex gap-3" :aria-label="`Message from ${message.name}`">
    <img :src="message.avatarUrl" alt="" class="size-8 shrink-0 rounded-full bg-raised" />
    <div class="min-w-0 flex-1 text-sm">
      <p class="flex flex-wrap items-baseline gap-x-2">
        <span class="font-medium wrap-anywhere">{{ message.name }}</span>
        <span v-if="message.isStaff" class="text-xs text-soft">Staff, via web</span>
        <time :datetime="message.time" class="text-xs text-faint">{{
          formatTime(message.time)
        }}</time>
        <span v-if="message.isEdited" class="text-xs text-faint">Edited</span>
      </p>
      <!-- Members write these. They are always text, never HTML -->
      <p v-if="message.content" class="mt-1 wrap-anywhere whitespace-pre-wrap">
        {{ message.content }}
      </p>
      <p
        v-for="(embed, index) in message.embeds"
        :key="index"
        class="mt-2 rounded-lg border border-line bg-raised px-3 py-2 wrap-anywhere whitespace-pre-wrap"
      >
        {{ embed }}
      </p>
      <ul v-if="message.files.length" class="mt-1 space-y-1">
        <li v-for="(file, index) in message.files" :key="index" class="wrap-anywhere">
          <a
            v-if="file.url"
            :href="file.url"
            target="_blank"
            rel="noopener noreferrer"
            class="underline hover:text-soft"
            >{{ file.name }}</a
          >
          <template v-else>{{ file.name }}</template>
        </li>
      </ul>
      <p v-if="message.note" class="mt-1 wrap-anywhere text-soft">{{ message.note }}</p>
    </div>
  </article>
</template>

<script setup>
/**
 * TicketMessage component
 * One message of a ticket, as plain text
 *
 * @example
 * <TicketMessage :message="message" />
 */
import { formatTime } from '@/utils/formatTime.js'

/**
 * Component props
 * @typedef {Object} Props
 * @property {Object} message - From api/_lib/ticketMessages.js
 */
defineProps({
  message: {
    type: Object,
    required: true,
  },
})
</script>
