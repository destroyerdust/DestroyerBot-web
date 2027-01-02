import { reactive } from 'vue'

/**
 * Replies that were not sent yet, by ticket ID. They stay while the user looks at another ticket or
 * page. Only in memory, because tickets are private
 */
export const ticketDrafts = reactive({})
