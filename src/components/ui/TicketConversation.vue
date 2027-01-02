<template>
  <section ref="section" aria-labelledby="ticket-heading" class="min-w-0 space-y-4">
    <h2 id="ticket-heading" ref="heading" tabindex="-1" class="text-xl font-medium wrap-anywhere">
      {{ ticket ? ticket.subject : error ? 'Ticket' : 'Loading ticket' }}
    </h2>

    <div v-if="error" role="alert" class="space-y-4">
      <p class="flex items-start gap-2 text-sm">
        <AppIcon name="warning" class="mt-0.5 text-negative" />
        {{ error }}
      </p>
      <button type="button" class="btn btn-secondary" @click="reload">Try again</button>
    </div>

    <template v-if="ticket">
      <div class="space-y-1 text-sm text-soft">
        <p class="wrap-anywhere">
          {{ formatNumber(ticket.number) }}, {{ ticket.typeName }}, opened by
          {{ ticket.openerName }},
          <a
            :href="`https://discord.com/channels/${guildId}/${ticket.threadId}`"
            target="_blank"
            rel="noopener noreferrer"
            class="underline hover:text-ink"
            >open in Discord</a
          >
        </p>
        <div role="status" class="space-y-1">
          <p class="wrap-anywhere">{{ stateText }}</p>
          <p v-if="ticket.closeReason" class="wrap-anywhere">Reason: {{ ticket.closeReason }}</p>
          <p v-if="ticket.pendingAction">{{ WORKING[ticket.pendingAction] }}</p>
          <p v-if="ticket.problem" class="flex items-start gap-2 wrap-anywhere text-accent">
            <AppIcon name="warning" class="mt-0.5" />
            {{ ticket.problem }}
          </p>
          <p v-if="delayed" class="text-accent">Updates are delayed</p>
        </div>
      </div>

      <!-- aria-disabled keeps the focus on a button while the bot works. Claim and Close turn into
           their opposite instead of being replaced, for the same reason -->
      <div class="flex flex-wrap gap-2">
        <button
          v-if="isOpen"
          type="button"
          class="btn btn-secondary aria-disabled:opacity-50"
          :aria-disabled="isLocked"
          @click="ask(ticket.claimedBy ? 'unclaim' : 'claim')"
        >
          {{ ticket.claimedBy ? 'Unclaim' : 'Claim' }}
        </button>
        <button
          ref="closeButton"
          type="button"
          class="btn btn-secondary aria-disabled:opacity-50"
          :aria-disabled="isLocked"
          :aria-expanded="isOpen ? isClosing : undefined"
          @click="isLocked || (isOpen ? toggleClosing() : ask('reopen'))"
        >
          {{ isOpen ? 'Close' : 'Reopen' }}
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          :aria-expanded="showPeople"
          @click="showPeople = !showPeople"
        >
          People
        </button>
      </div>

      <form
        v-if="isClosing && isOpen"
        aria-label="Close this ticket"
        class="space-y-2 rounded-lg border border-line bg-card p-4"
        @submit.prevent="close"
        @keydown.esc="toggleClosing"
      >
        <label for="ticket-reason" class="block text-sm text-soft">Reason, which is optional</label>
        <textarea
          id="ticket-reason"
          ref="reasonInput"
          v-model="reason"
          maxlength="500"
          rows="2"
          class="field"
          aria-describedby="ticket-reason-help"
        ></textarea>
        <p id="ticket-reason-help" class="text-xs text-faint">
          Everyone in the ticket sees it. Up to 500 characters
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            type="submit"
            class="btn btn-primary aria-disabled:opacity-50"
            :aria-disabled="isLocked"
          >
            Close ticket
          </button>
          <button type="button" class="btn btn-secondary" @click="toggleClosing">Cancel</button>
        </div>
      </form>

      <TicketPeople
        v-if="showPeople"
        :endpoint="endpoint"
        :ticket="ticket"
        :locked="isLocked"
        :last-message-id="shown.messages.at(-1)?.id"
        class="rounded-lg border border-line bg-card p-4"
        @add="userId => ask('add', { userId })"
        @remove="userId => ask('remove', { userId })"
      />

      <!-- tabindex lets the keyboard scroll it -->
      <div
        ref="log"
        role="log"
        aria-label="Messages"
        tabindex="0"
        :aria-busy="loadingOlder"
        class="max-h-[60vh] space-y-5 overflow-y-auto rounded-xl border border-line bg-card p-4"
      >
        <button
          v-if="shown.hasOlder"
          type="button"
          class="btn btn-secondary aria-disabled:opacity-50"
          :aria-disabled="loadingOlder"
          @click="loadingOlder || loadOlder()"
        >
          Show older messages
        </button>
        <p v-if="messagesProblem" class="flex items-start gap-2 text-sm text-accent">
          <AppIcon name="warning" class="mt-0.5" />
          {{ messagesProblem }}
        </p>
        <TicketMessage v-for="message in shown.messages" :key="message.id" :message="message" />
      </div>

      <p v-if="!isOpen" class="text-sm text-soft">This ticket is closed. Reopen it to reply.</p>
      <form v-else class="space-y-2" aria-label="Reply" @submit.prevent="reply">
        <label for="ticket-reply" class="block text-sm text-soft">Your reply</label>
        <textarea
          id="ticket-reply"
          v-model="ticketDrafts[ticketId]"
          rows="4"
          class="field"
          :readonly="sending"
          :aria-invalid="isTooLong"
          aria-describedby="ticket-reply-length ticket-reply-help"
          @keydown.ctrl.enter.prevent="reply"
          @keydown.meta.enter.prevent="reply"
        ></textarea>
        <p v-if="replyError" role="alert" class="flex items-start gap-2 text-sm text-accent">
          <AppIcon name="warning" class="mt-0.5" />
          {{ replyError }}
        </p>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="submit"
            class="btn btn-primary aria-disabled:opacity-50"
            :aria-disabled="!canSend"
          >
            {{ sending ? 'Sending' : replyError ? 'Try again' : 'Send' }}
          </button>
          <p
            id="ticket-reply-length"
            class="text-xs tabular-nums"
            :class="isTooLong ? 'text-negative' : 'text-faint'"
          >
            {{ text.length.toLocaleString('en-US') }} of
            {{ maxReplyLength.toLocaleString('en-US') }} characters<template v-if="isTooLong"
              >. Make it shorter to send it</template
            >
          </p>
        </div>
        <p id="ticket-reply-help" class="text-xs text-faint">
          The bot posts it with your name. Press Ctrl and Enter to send
        </p>
      </form>
    </template>
  </section>
</template>

<script setup>
/**
 * TicketConversation component
 * One ticket with its messages, a box to reply and the actions for staff. Loads new messages every 5
 * seconds while the page is in view. Give it the ticket ID as its key
 *
 * @example
 * <TicketConversation :key="id" :guild-id="guildId" :ticket-id="id" :me="me" @changed="reloadList" />
 */
import { computed, nextTick, ref } from 'vue'
import { useNotification } from '@/composables/useNotification.js'
import { usePolling } from '@/composables/usePolling.js'
import { NOTIFICATION_DURATION, POLL_DELAY, TICKET_DELAY } from '@/utils/animations.js'
import { callApi } from '@/utils/callApi.js'
import { formatTime } from '@/utils/formatTime.js'
import { keepFocus } from '@/utils/keepFocus.js'
import { ticketDrafts } from '@/utils/ticketDrafts.js'
import { formatNumber, mergeMessages } from '@/utils/ticketMessages.js'
import AppIcon from '@/components/ui/AppIcon.vue'
import TicketMessage from '@/components/ui/TicketMessage.vue'
import TicketPeople from '@/components/ui/TicketPeople.vue'

const WORKING = {
  claim: 'Waiting for the bot to claim this ticket',
  unclaim: 'Waiting for the bot to unclaim this ticket',
  close: 'Waiting for the bot to close this ticket',
  reopen: 'Waiting for the bot to reopen this ticket',
  add: 'Waiting for the bot to add someone',
  remove: 'Waiting for the bot to remove someone',
}

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} guildId - Server ID
 * @property {string} ticketId
 * @property {{id: string, name: string}} me - Who is signed in
 */
const props = defineProps({
  guildId: {
    type: String,
    required: true,
  },
  ticketId: {
    type: String,
    required: true,
  },
  me: {
    type: Object,
    required: true,
  },
})

// The list shows the same state, and may have to drop the ticket
const emit = defineEmits(['changed'])

const { showNotification } = useNotification()
const endpoint = `/api/guilds/${props.guildId}/tickets`

const section = ref(null)
const heading = ref(null)
const log = ref(null)
const closeButton = ref(null)
const reasonInput = ref(null)

/** From api/_guilds/tickets.js, or null while it is not loaded or when it may not be seen */
const ticket = ref(null)
/** The messages on screen, the oldest first */
const shown = ref(null)
const messagesProblem = ref(null)
const maxReplyLength = ref(0)
const error = ref('')
const delayed = ref(false)
const loadingOlder = ref(false)

const busy = ref(false)
const isClosing = ref(false)
const reason = ref('')
const showPeople = ref(false)
const sending = ref(false)
const replyError = ref('')

const isOpen = computed(() => ticket.value.status === 'open')
const isLocked = computed(() => busy.value || Boolean(ticket.value.pendingAction))
const stateText = computed(() => {
  const { claimedBy, closedAt, closedBy, waitingOn } = ticket.value
  if (!isOpen.value) return `Closed by ${closedBy ?? 'the bot'} on ${formatTime(closedAt)}`
  const claimer = claimedBy?.id === props.me.id ? 'you' : claimedBy?.name
  return `Waiting on ${waitingOn}. ${claimer ? `Claimed by ${claimer}` : 'Nobody has claimed it'}`
})

const text = computed(() => (ticketDrafts[props.ticketId] ?? '').trim())
const isTooLong = computed(() => text.value.length > maxReplyLength.value)
const canSend = computed(() => text.value !== '' && !isTooLong.value && !sending.value)

const show = async data => {
  const isAtEnd =
    !log.value || log.value.scrollHeight - log.value.scrollTop - log.value.clientHeight < 40
  const before = JSON.stringify(ticket.value)
  await keepFocus(
    () => section.value,
    () => heading.value,
    () => {
      ticket.value = data.ticket
      shown.value = mergeMessages(shown.value, data)
      messagesProblem.value = data.messagesProblem
      maxReplyLength.value = data.maxReplyLength
      error.value = ''
      delayed.value = false
    }
  )
  // Someone who reads older messages stays there
  if (isAtEnd && log.value) log.value.scrollTop = log.value.scrollHeight
  if (before !== 'null' && before !== JSON.stringify(data.ticket)) emit('changed')
}

const { reload } = usePolling(async isCurrent => {
  try {
    const data = await callApi(`${endpoint}?${new URLSearchParams({ id: props.ticketId })}`)
    if (!isCurrent()) return null
    await show(data)
    return data.ticket.pendingAction ? POLL_DELAY : TICKET_DELAY.CONVERSATION
  } catch (err) {
    if (!isCurrent()) return null
    if ([401, 403, 404].includes(err.status)) {
      // The user may no longer read this, so it can't stay on screen
      ticket.value = null
      shown.value = null
      error.value = err.message
      emit('changed')
      return null
    }
    if (ticket.value) delayed.value = true
    else error.value = err.message
    return TICKET_DELAY.SLOW
  }
})

const loadOlder = async () => {
  loadingOlder.value = true
  const before = shown.value.messages[0].id
  try {
    const query = new URLSearchParams({ id: props.ticketId, before })
    const older = await callApi(`${endpoint}?${query}`)
    // A long break replaced the messages meanwhile, or the ticket is gone
    if (shown.value?.messages[0].id !== before) return
    const { scrollHeight, scrollTop } = log.value
    await keepFocus(
      () => log.value,
      () => log.value,
      () => {
        shown.value = {
          messages: [...older.messages, ...shown.value.messages],
          hasOlder: older.hasOlder,
        }
      }
    )
    log.value.scrollTop = scrollTop + log.value.scrollHeight - scrollHeight
  } catch (err) {
    showNotification(err.message, 'error', NOTIFICATION_DURATION.LONG)
  } finally {
    loadingOlder.value = false
  }
}

/** Asks the bot to change the ticket. Returns whether it was asked */
const ask = async (action, fields) => {
  if (isLocked.value) return false
  busy.value = true
  try {
    await callApi(endpoint, { action, id: props.ticketId, ...fields })
    await reload()
    return true
  } catch (err) {
    showNotification(err.message, 'error', NOTIFICATION_DURATION.LONG)
    // Someone else was faster
    if (err.status === 409 || err.status === 404) reload()
    return false
  } finally {
    busy.value = false
  }
}

const toggleClosing = async () => {
  isClosing.value = !isClosing.value
  await nextTick()
  if (isClosing.value) reasonInput.value.focus()
  else closeButton.value?.focus()
}

const close = async () => {
  if (!(await ask('close', { reason: reason.value }))) return
  reason.value = ''
  if (isClosing.value) toggleClosing()
}

const reply = async () => {
  if (!canSend.value) return
  sending.value = true
  replyError.value = ''
  try {
    const { message } = await callApi(endpoint, {
      action: 'reply',
      id: props.ticketId,
      content: text.value,
    })
    delete ticketDrafts[props.ticketId]
    if (shown.value) {
      shown.value.messages.push(message)
      await nextTick()
      if (log.value) log.value.scrollTop = log.value.scrollHeight
    }
    reload()
  } catch (err) {
    replyError.value = err.message
    if (err.status === 409 || err.status === 404) reload()
  } finally {
    sending.value = false
  }
}
</script>
