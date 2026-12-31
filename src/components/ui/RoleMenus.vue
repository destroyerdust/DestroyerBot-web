<template>
  <SettingCard
    title="Role menus"
    description="Post a message with buttons or a dropdown, so members can pick their own roles"
  >
    <p v-if="loading" role="status" class="text-sm text-soft">Loading role menus</p>

    <div v-else-if="loadError" role="alert" class="space-y-4">
      <p class="flex items-start gap-2 text-sm">
        <AppIcon name="warning" class="mt-0.5 text-negative" />
        {{ loadError }}
      </p>
      <button type="button" class="btn btn-secondary" @click="loadMenus">Try again</button>
    </div>

    <template v-else-if="!form">
      <p v-if="menus.length === 0" class="text-sm text-soft">No role menus yet</p>
      <ul v-else class="space-y-2">
        <li
          v-for="menu in menus"
          :key="menu.id"
          class="flex items-center gap-4 rounded-lg border border-line bg-raised py-2 pr-2 pl-3"
        >
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm">{{ menu.title }}</p>
            <p class="text-xs text-soft">
              {{ menu.roles.length === 1 ? '1 role' : `${menu.roles.length} roles` }},
              <a
                v-if="menu.messageId"
                :href="postUrl(menu)"
                target="_blank"
                rel="noopener noreferrer"
                class="underline hover:text-ink"
                :aria-label="`Open the post of ${menu.title} in Discord`"
                >posted in {{ channelName(menu.channelId) }}</a
              >
              <template v-else>not posted</template>
            </p>
          </div>
          <button
            type="button"
            class="btn btn-secondary"
            :aria-label="`Edit ${menu.title}`"
            @click="openEditor(menu)"
          >
            Edit
          </button>
        </li>
      </ul>
      <button
        ref="newMenuButton"
        type="button"
        class="btn btn-secondary"
        :disabled="menus.length >= MAX"
        @click="openEditor(NEW_MENU)"
      >
        {{ menus.length >= MAX ? 'Delete a menu to add another' : 'New menu' }}
      </button>
    </template>

    <template v-else>
      <form class="space-y-4" :inert="busy" @submit.prevent="save">
        <div class="space-y-2">
          <label for="role-menu-title" class="block text-sm text-soft">Title</label>
          <input
            id="role-menu-title"
            ref="titleInput"
            v-model="form.title"
            type="text"
            maxlength="100"
            required
            class="field"
          />
        </div>
        <div class="space-y-2">
          <label for="role-menu-description" class="block text-sm text-soft">Description</label>
          <textarea
            id="role-menu-description"
            v-model="form.description"
            maxlength="2000"
            rows="3"
            class="field"
          ></textarea>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="space-y-2">
            <label for="role-menu-style" class="block text-sm text-soft">Style</label>
            <select id="role-menu-style" v-model="form.style" class="field">
              <option value="buttons">Buttons</option>
              <option value="dropdown">Dropdown</option>
            </select>
          </div>
          <div class="space-y-2">
            <label for="role-menu-mode" class="block text-sm text-soft">Members can have</label>
            <select id="role-menu-mode" v-model="form.mode" class="field">
              <option value="several">Several roles from this menu</option>
              <option value="one">One role from this menu</option>
            </select>
          </div>
        </div>
        <div class="space-y-2">
          <label for="role-menu-required" class="block text-sm text-soft">Required role</label>
          <select id="role-menu-required" v-model="form.requiredRoleId" class="field">
            <option :value="null">None, everyone can use this menu</option>
            <option
              v-if="form.requiredRoleId && !findRole(form.requiredRoleId)"
              :value="form.requiredRoleId"
            >
              {{ roleName(form.requiredRoleId) }}
            </option>
            <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
          </select>
          <p
            v-if="isDeleted(form.requiredRoleId)"
            class="flex items-start gap-2 text-sm text-accent"
          >
            <AppIcon name="warning" class="mt-0.5" />
            This role was deleted, so nobody can use the menu. Pick another or none
          </p>
        </div>

        <fieldset class="min-w-0 space-y-2">
          <legend class="text-sm text-soft">Roles</legend>
          <p v-if="roleWarning" class="flex items-start gap-2 text-sm text-accent">
            <AppIcon name="warning" class="mt-0.5" />
            {{ roleWarning }}
          </p>
          <ol v-if="form.roles.length" class="space-y-2">
            <li
              v-for="(role, index) in form.roles"
              :key="role.roleId"
              class="space-y-2 rounded-lg border border-line p-3"
            >
              <div class="flex items-center gap-1">
                <span class="mr-auto truncate text-sm">{{ roleName(role.roleId) }}</span>
                <button
                  type="button"
                  :class="iconButton"
                  :disabled="index === 0"
                  :aria-label="`Move ${roleName(role.roleId)} up`"
                  @click="move(index, -1, $event.currentTarget)"
                >
                  <AppIcon name="arrow-up" />
                </button>
                <button
                  type="button"
                  :class="iconButton"
                  :disabled="index === form.roles.length - 1"
                  :aria-label="`Move ${roleName(role.roleId)} down`"
                  @click="move(index, 1, $event.currentTarget)"
                >
                  <AppIcon name="arrow-up" class="rotate-180" />
                </button>
                <button
                  type="button"
                  :class="iconButton"
                  :aria-label="`Remove ${roleName(role.roleId)}`"
                  @click="form.roles.splice(index, 1)"
                >
                  <AppIcon name="x" />
                </button>
              </div>
              <div class="flex gap-2">
                <input
                  v-model="role.emoji"
                  type="text"
                  placeholder="Emoji"
                  class="field w-24 shrink-0"
                  :aria-label="`Emoji for ${roleName(role.roleId)}`"
                  aria-describedby="role-menu-emoji-help"
                />
                <input
                  v-model="role.label"
                  type="text"
                  maxlength="80"
                  :placeholder="roleName(role.roleId)"
                  class="field min-w-0"
                  :aria-label="`Label for ${roleName(role.roleId)}`"
                />
              </div>
              <p v-if="problem(role.roleId)" class="flex items-start gap-2 text-sm text-accent">
                <AppIcon name="warning" class="mt-0.5" />
                {{ problem(role.roleId) }}
              </p>
            </li>
          </ol>
          <select
            class="field"
            aria-label="Add a role"
            :disabled="form.roles.length >= MAX || availableRoles.length === 0"
            @change="addRole($event.target)"
          >
            <option value="">
              {{ form.roles.length >= MAX ? 'Remove a role to add another' : 'Add a role' }}
            </option>
            <option v-for="role in availableRoles" :key="role.id" :value="role.id">
              {{ role.name }}
            </option>
          </select>
          <p id="role-menu-emoji-help" class="text-xs text-faint">
            For an emoji of this server, send
            <code class="font-mono text-soft">\:name:</code> in Discord and paste the result here
          </p>
        </fieldset>

        <div class="space-y-2">
          <p id="role-menu-preview" class="text-sm text-soft">Preview</p>
          <div
            role="group"
            aria-labelledby="role-menu-preview"
            class="space-y-2 rounded-lg border border-line bg-card p-4 text-sm"
          >
            <div class="rounded border-l-4 border-blurple bg-raised p-4 wrap-anywhere">
              <p class="font-semibold">{{ form.title || 'Title' }}</p>
              <p v-if="form.description" class="mt-1 whitespace-pre-wrap text-soft">
                {{ form.description }}
              </p>
            </div>
            <p
              v-if="form.style === 'dropdown' && form.roles.length"
              class="rounded-lg border border-line bg-raised px-3 py-2 text-soft"
            >
              Pick {{ form.mode === 'one' ? 'a role' : 'roles' }} to add or remove
            </p>
            <ul
              v-if="form.roles.length"
              :class="form.style === 'dropdown' ? 'space-y-1 px-3' : 'flex flex-wrap gap-2'"
            >
              <li
                v-for="role in form.roles"
                :key="role.roleId"
                :class="[
                  'flex max-w-full items-center gap-2',
                  form.style === 'buttons' && 'rounded-lg bg-raised px-3 py-1.5 font-medium',
                ]"
              >
                <img
                  v-if="customEmojiUrl(role.emoji)"
                  :src="customEmojiUrl(role.emoji)"
                  alt=""
                  class="size-5 shrink-0"
                />
                <span v-else-if="role.emoji">{{ role.emoji }}</span>
                <span class="truncate">{{ role.label.trim() || roleName(role.roleId) }}</span>
              </li>
            </ul>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <button type="submit" class="btn btn-primary" :disabled="busy">Save menu</button>
          <button type="button" class="btn btn-secondary" :disabled="busy" @click="closeEditor">
            {{ isDirty ? 'Cancel' : 'Back to menus' }}
          </button>
        </div>
      </form>

      <div v-if="form.id" class="space-y-4 border-t border-line pt-4">
        <p class="text-sm text-soft">
          <a
            v-if="form.messageId"
            :href="postUrl(form)"
            target="_blank"
            rel="noopener noreferrer"
            class="underline hover:text-ink"
            >Posted in {{ channelName(form.channelId) }}</a
          >
          <template v-else>Not posted</template>
        </p>
        <ChannelSelector
          v-model="postChannelId"
          :channels="channels"
          label="Channel for the post"
          :warning="channelWarning"
        />
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="busy || isDirty || !postChannelId"
            @click="post"
          >
            {{ form.messageId ? 'Move post' : 'Post menu' }}
          </button>
          <button type="button" class="btn btn-secondary" :disabled="busy" @click="remove">
            Delete menu
          </button>
          <p v-if="isDirty" class="text-xs text-faint">Save your changes before posting</p>
        </div>
      </div>
      <p v-else class="text-xs text-faint">Save the menu first, then you can post it</p>
    </template>
  </SettingCard>
</template>

<script setup>
/**
 * RoleMenus component
 * Lists the role menus of a server and edits, posts and deletes them. Saves on its own, so it goes
 * outside the settings form
 *
 * @example
 * <RoleMenus :guild-id="guildId" :roles="roles" :channels="channels" />
 */
import { computed, nextTick, onMounted, ref } from 'vue'
import { useNotification } from '@/composables/useNotification.js'
import { NOTIFICATION_DURATION } from '@/utils/animations.js'
import AppIcon from '@/components/ui/AppIcon.vue'
import ChannelSelector from '@/components/ui/ChannelSelector.vue'
import SettingCard from '@/components/ui/SettingCard.vue'

/** Most menus in a server, and most roles in a menu */
const MAX = 25

const NEW_MENU = {
  title: '',
  description: '',
  style: 'buttons',
  mode: 'several',
  requiredRoleId: null,
  roles: [],
}

const iconButton =
  'flex size-9 shrink-0 items-center justify-center rounded-md text-soft transition-colors hover:text-ink disabled:pointer-events-none disabled:opacity-50'

/**
 * Component props
 * @typedef {Object} Props
 * @property {string} guildId - Server ID
 * @property {Role[]} roles - All roles of the server, as in RoleSelector. Empty while they are not loaded
 * @property {Channel[]} channels - Text channels, as in ChannelSelector
 * @property {string} [roleWarning] - Why roles can't be picked
 * @property {string} [channelWarning] - Why channels can't be picked
 */
const props = defineProps({
  guildId: {
    type: String,
    required: true,
  },
  roles: {
    type: Array,
    required: true,
  },
  channels: {
    type: Array,
    required: true,
  },
  roleWarning: {
    type: String,
    default: '',
  },
  channelWarning: {
    type: String,
    default: '',
  },
})

const { showNotification } = useNotification()

const menus = ref([])
const loading = ref(true)
const loadError = ref('')
const busy = ref(false)

// The menu that is open in the editor, with unsaved changes, or null while the list shows
const form = ref(null)
const savedFields = ref('')
const postChannelId = ref(null)

const titleInput = ref(null)
const newMenuButton = ref(null)

const editableFields = ({ title, description, style, mode, requiredRoleId, roles }) => ({
  title,
  description,
  style,
  mode,
  requiredRoleId,
  roles: roles.map(role => ({ ...role, emoji: role.emoji?.trim() || null })),
})

const isDirty = computed(() => JSON.stringify(editableFields(form.value)) !== savedFields.value)

const findRole = id => props.roles.find(role => role.id === id)
const roleName = id => findRole(id)?.name ?? `Role ${id}`
const isDeleted = id => Boolean(id) && props.roles.length > 0 && !findRole(id)

const problem = id => {
  if (isDeleted(id)) return 'This role was deleted. Saving removes it from the menu'
  return findRole(id)?.botCanGive === false ? "The bot can't give out this role" : ''
}

const availableRoles = computed(() =>
  props.roles.filter(
    role =>
      role.botCanGive &&
      role.userCanPick &&
      !form.value.roles.some(({ roleId }) => roleId === role.id)
  )
)

const channelName = id => {
  const channel = props.channels.find(({ id: other }) => other === id)
  return channel ? `#${channel.name}` : 'a channel'
}
const postUrl = ({ channelId, messageId }) =>
  `https://discord.com/channels/${props.guildId}/${channelId}/${messageId}`

const customEmojiUrl = emoji => {
  const [, animated, id] = emoji?.trim().match(/^<(a?):\w+:(\d+)>$/) ?? []
  return id && `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}?size=40`
}

/**
 * Calls the role menus endpoint
 * @param {Object} [body] - Action to send. Without it, the menus are loaded
 * @returns {Promise<Object>} The response
 * @throws {Error} With a message that can be shown to the user
 */
const callApi = async body => {
  let response
  let data
  try {
    response = await fetch(`/api/guilds/${props.guildId}/rolemenus`, {
      credentials: 'include',
      ...(body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
    data = await response.json()
  } catch (err) {
    console.error('Error calling the role menus endpoint:', err)
  }
  if (response?.ok && data) return data
  // These explain what to do. Other errors are not meant for users
  const explained = [400, 404, 409, 502, 503].includes(response?.status)
  throw new Error((explained && data?.error) || 'Something went wrong. Try again later.')
}

const loadMenus = async () => {
  loading.value = true
  loadError.value = ''
  try {
    menus.value = (await callApi()).menus
  } catch (err) {
    loadError.value = err.message
  } finally {
    loading.value = false
  }
}

/**
 * Runs one action at a time, so a double click can't create two menus. The form can't be changed
 * meanwhile, because the answer replaces it
 */
const run = async action => {
  const focused = document.activeElement
  busy.value = true
  try {
    await action()
  } catch (err) {
    showNotification(err.message, 'error', NOTIFICATION_DURATION.LONG)
  } finally {
    busy.value = false
    // Blocking the form drops the focus
    await nextTick()
    if (document.activeElement === document.body) focused.focus()
  }
}

const edit = menu => {
  // structuredClone does not accept Vue's reactive objects
  form.value = JSON.parse(JSON.stringify(menu))
  savedFields.value = JSON.stringify(editableFields(menu))
}

const openEditor = async menu => {
  edit(menu)
  postChannelId.value = null
  await nextTick()
  titleInput.value.focus()
}

const showList = async () => {
  form.value = null
  await nextTick()
  newMenuButton.value.focus()
}

const closeEditor = () => {
  if (!isDirty.value || confirm('Discard your changes to this menu?')) showList()
}

const showSaved = menu => {
  menus.value = [...menus.value.filter(({ id }) => id !== menu.id), menu].sort((a, b) =>
    a.title.localeCompare(b.title)
  )
  edit(menu)
}

const save = () =>
  run(async () => {
    const { id, version } = form.value
    const { menu, warning } = await callApi({
      ...(id ? { action: 'save', id, version } : { action: 'create' }),
      menu: editableFields(form.value),
    })
    showSaved(menu)
    if (warning) showNotification(warning, 'warning', NOTIFICATION_DURATION.LONG)
    else showNotification('Menu saved', 'success')
  })

const post = () =>
  run(async () => {
    const body = { action: 'post', id: form.value.id, channelId: postChannelId.value }
    showSaved((await callApi(body)).menu)
    postChannelId.value = null
    showNotification('Menu posted', 'success')
  })

const remove = () => {
  const { id, title, messageId } = form.value
  const what = messageId ? `"${title}" and its post` : `"${title}"`
  if (!confirm(`Delete ${what}? You can't undo this.`)) return
  run(async () => {
    await callApi({ action: 'delete', id })
    menus.value = menus.value.filter(menu => menu.id !== id)
    showNotification('Menu deleted', 'success')
    await showList()
  })
}

const addRole = select => {
  form.value.roles.push({ roleId: select.value, label: '', emoji: null })
  select.value = ''
}

const move = async (index, step, button) => {
  const [role] = form.value.roles.splice(index, 1)
  form.value.roles.splice(index + step, 0, role)
  // Moving the row drops the focus. At either end this button is disabled, so the other one gets it
  await nextTick()
  const other = step < 0 ? button.nextElementSibling : button.previousElementSibling
  const target = button.disabled ? other : button
  target.focus()
}

onMounted(loadMenus)
</script>
